const { withViewer, withKinOrder, canAccessClan, loadChatbotContext, restoreMemoryFromHistory } = require('./chatbotContext');
const { resolveOwnedConversationId, storeChatbotMessage, maybeGenerateConversationTitle } = require('./chatbotHistoryStore');
const { dispatchIntent } = require('./chatbotIntentDispatch');
const { narrowedResponse, ambiguityResponse, askKinOrderClarification } = require('./chatbotPeople');
const { isCommonChatShortcut, buildSuggestedQuestions, buildShortcutReply } = require('./chatbotReplies');
const { withTreeFields } = require('./chatbotResponseMeta');
const { sanitizeMessage, looksLikePromptInjection } = require('./chatbotSecurity');
const { finishAnswer } = require('./chatbotTurnResponse');
const { toPositiveId } = require('./chatbotUtils');
const { clarifyChild } = require('./childQuestions');
const { resolvePendingClarification, rememberedPersonFor, persistPendingFromPayload } = require('./clarificationFlow');
const { viewKey, visibleMemory } = require('./currentVisibility');
const { correctQuestion, isSelectionRequest } = require('./conversationCorrection');
const { rewriteEllipsis, findPronoun, rewritePronoun } = require('./conversationFlowService');
const { buildConversationSessionId, getConversationMemory } = require('./conversationMemoryService');
const { buildEventCommandPayload } = require('./handlers/eventCommands');
const { handleNamedRelationshipExpression } = require('./handlers/relationshipExpressions');
const { rephrase } = require('./intents/rephrase');
const { getKinOrderContext } = require('./kinshipBirthOrder');
const { answerListStatus } = require('./listFollowUp');
const { normalizePlannedEntities } = require('./plannedEntities');
const { resolvePossibleOrder } = require('./possibleOrder');
const queryPlanner = require('./queryPlannerService');
const relationshipEngine = require('./relationshipEngine');
const { runWithQuestion } = require('./text/nameMatch');
const { normalizeTypingDetailed } = require('./typingNormalizer');
const { resolveViewerPersonId } = require('./viewerPerson');

// POST /api/chatbot/ask
//   messageId     id tin nhắn trả lời đã lưu (null nếu không lưu được) -> dùng cho POST /messages/:id/feedback;
//                 lịch sử (GET /history) trả cùng id ở `id`
//   personIds     mọi id người được nhắc trong câu trả lời, người trọng tâm đứng đầu (cho nút "Xem trên cây"); [] nếu không có
//   relationshipPath  (câu hỏi quan hệ) mảng bước quan hệ, [] khi không có một đường duy nhất; kèm pathNodes, relationshipLabel,
//                 pathVisualizer, evidence, sourcePerson/targetPerson khi có; pathPeople [{ id, name }] và kinshipReason (relationPathDetails.js)
exports.ask = withViewer(withKinOrder(async (req, res) => {
    const startedAt = Date.now();
    const timings = {};
    try {
        const body = req.body || {};
        const rawMessage = sanitizeMessage(body.message || '');
        const normalized = normalizeTypingDetailed(rawMessage);
        const message = normalized.text || rawMessage;
        const clanId = toPositiveId(body.clanId || body.clan_id || req.user?.clan_id);
        const accountId = toPositiveId(req.user?.id || req.user?.account_id);
        const currentMemberId = await resolveViewerPersonId(accountId, req.user?.person_id, clanId, body.currentMemberId || body.current_member_id);
        if (!message) {
            return res.status(400).json({ success: false, message: 'message là bắt buộc' });
        }
        if (looksLikePromptInjection(message)) {
            return res.status(400).json({
                success: false,
                code: 'CHATBOT_UNSAFE_PROMPT',
                message: 'Câu hỏi có nội dung yêu cầu bỏ qua dữ liệu hoặc hướng dẫn hệ thống nên đã bị từ chối.',
            });
        }
        if (!clanId) {
            return res.status(400).json({ success: false, message: 'clanId là bắt buộc' });
        }
        if (!(await canAccessClan(req, clanId, currentMemberId))) {
            return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập dòng họ này' });
        }

        const memorySessionId = buildConversationSessionId({
            sessionId: body.sessionId || body.session_id || body.conversationId || body.conversation_id,
            userId: accountId || currentMemberId,
            clanId,
        });
        const conversationMemory = getConversationMemory(memorySessionId);
        const conversationId = await resolveOwnedConversationId(accountId, body.conversationId || body.conversation_id);
        const chatbotContext = await loadChatbotContext({
            clanId,
            currentMemberId,
            conversationId, message, user: req.user,
        });
        if (!res.locals) res.locals = {};
        res.locals.chatbotTurn = { memorySessionId, conversationId, clanId, accountId, currentMemberId, message, rawMessage, user: req.user, forced: null, pending: null, viewKey: () => viewKey(clanId) };
        const memory = conversationMemory || await restoreMemoryFromHistory(conversationId, memorySessionId, { clanId, accountId, currentMemberId }).catch(() => null);

        const context = {
            req, res, body, rawMessage, normalized, clanId, accountId, currentMemberId,
            memorySessionId, conversationMemory, conversationId, chatbotContext, turn: res.locals.chatbotTurn,
            startedAt, timings,
        };
        const question = await resolveQuestion(context, message, memory);
        if ('response' in question) return question.response;
        if (isCommonChatShortcut(question.message)) return await answerShortcut(context, question.message);

        // Khi chọn cách gọi, dấu của tên đến từ câu ban đầu, không phải từ “ý tôi là số 2”.
        return await runWithQuestion(question.typedQuestion || rawMessage, async () => {
            const plan = await planQuestion(context, question);
            if (!plan) return;
            const responsePayload = await dispatchIntent(context, question, plan);
            return finishAnswer(context, question.message, plan, responsePayload);
        });
    } catch (error) {
        console.error('chatbot ask error:', error);
        return res.status(500).json({
            success: false,
            message: 'Không thể xử lý câu hỏi chatbot',
        });
    }
}));

async function resolveQuestion(context, message, memory) {
    const { res, body, normalized, clanId, currentMemberId, memorySessionId, turn } = context;
    // Đang hỏi lại (trùng tên, từ mơ hồ, thứ bậc Nam/Bắc): nhận lựa chọn (chip, "1", "người thứ hai", "sinh 1965", chữ có dấu).
    const resolution = await resolvePendingClarification({
        turn, message, memory, choiceId: toPositiveId(body.clarificationChoice || body.clarification_choice), kinOrderContext: getKinOrderContext(),
    });
    if (resolution.clarification) return { response: await narrowedResponse(res, resolution) };
    if (!resolution.pending && isSelectionRequest(message)) {
        const prompt = 'Tôi chưa có danh sách để bạn chọn. Bạn hãy gửi lại câu hỏi kèm tên người hoặc quan hệ cần tra nhé.';
        return { response: await answerShortcut(context, message, prompt) };
    }
    if (resolution.pending) memory = getConversationMemory(memorySessionId) || memory;
    if (resolution.restarted) message = resolution.message;
    memory = await visibleMemory(memory, { clanId, currentMemberId });
    const corrected = !resolution.option && !resolution.restarted && correctQuestion(message, memory);
    const followUp = !resolution.option && memory && (corrected || rewriteEllipsis(message, memory));
    // “Còn mẹ?” chỉ có tên người vừa chọn sau khi đã khôi phục câu hỏi đầy đủ.
    const lookup = followUp?.kind === 'relation' ? followUp.message : message;
    const remembered = resolution.option || resolution.restarted || corrected ? null : rememberedPersonFor(memorySessionId, lookup);
    if (remembered && !turn.forced) turn.forced = { personId: remembered.personId, subject: remembered.subject, remembered: true };
    if (resolution.option) message = resolution.message;
    else if (memory) {
        message = followUp?.message || message;
        if (followUp?.subject) turn.forced = { personId: followUp.subject.id, subject: followUp.subject.name };
        if (findPronoun(message)) {
            const pronounGraph = await relationshipEngine.loadClanGraph(clanId).catch(() => null);
            const rewritten = rewritePronoun(message, memory, (id) => pronounGraph?.people.get(Number(id)) || null, { selfId: currentMemberId });
            if (rewritten?.clarify) return { response: await narrowedResponse(res, rewritten.clarify) };
            if (rewritten) message = rewritten.message;
            // Đại từ chỉ đúng một người đã nhắc: ghim người đó, kẻo tên trùng thì lại hỏi "người nào".
            if (rewritten) turn.forced = { personId: rewritten.person.id, subject: rewritten.person.name };
        }
    }
    const order = await resolvePossibleOrder(turn, normalized.possibleOrder, message);
    turn.message = message = order.message;
    if (order.candidates) return { response: ambiguityResponse(res, 'kinship_birth_order', order.candidates, normalized.possibleOrder.title, clanId) };
    const kinOrderQuestion = await askKinOrderClarification({ res, clanId, currentMemberId, message });
    if (kinOrderQuestion) return { response: kinOrderQuestion };
    const typedQuestion = resolution.option && resolution.pending.kind === 'ambiguous_term' ? resolution.pending.message : null;
    return { message, memory, typedQuestion };
}

async function answerShortcut(context, message, prompt) {
    const { req, res, chatbotContext, conversationId, clanId, accountId, currentMemberId, rawMessage } = context;
    const suggestedQuestions = buildSuggestedQuestions(chatbotContext.userProfile, chatbotContext.clanInfo);
    const reply = prompt || buildShortcutReply(message, chatbotContext.userProfile, chatbotContext.clanInfo);
    let responsePayload = {
        success: true,
        intent: 'general_chat',
        answer: reply,
        reply,
        suggestedQuestions,
        suggestions: suggestedQuestions.map((text) => ({ type: 'quick_question', text })),
        confidence: 1,
        source: 'rule_shortcut',
        planner: {
            source: 'rule_shortcut',
            accepted: true,
            aiServerSkipped: true,
        },
        ai: {
            plannerUsed: false,
            explanationUsed: false,
        },
    };

    await storeChatbotMessage({
        conversationId,
        clanId,
        accountId,
        currentMemberId,
        role: 'user',
        message: rawMessage,
        intent: responsePayload.intent,
        confidence: responsePayload.confidence,
        metadata: { planner: responsePayload.planner },
    }, req.user);
    responsePayload = withTreeFields(responsePayload, { currentMemberId });
    responsePayload.messageId = await storeChatbotMessage({
        conversationId,
        clanId,
        accountId,
        currentMemberId,
        role: 'assistant',
        message: responsePayload.answer,
        intent: responsePayload.intent,
        confidence: responsePayload.confidence,
        metadata: responsePayload,
    }, req.user);
    if (conversationId) {
        maybeGenerateConversationTitle(conversationId, { clanId, accountId, currentMemberId }).catch(() => {});
    }
    if (req.app?.locals?.emitToAccount && accountId) {
        req.app.locals.emitToAccount(accountId, 'chatbot_answered', {
            clanId,
            currentMemberId,
            intent: responsePayload.intent,
            confidence: responsePayload.confidence,
        });
    }
    return res.json(responsePayload);
}

async function planQuestion(context, { message, memory }) {
    const { req, res, body, turn, clanId, currentMemberId, accountId, conversationMemory,
        chatbotContext, timings, startedAt, conversationId, rawMessage } = context;
    const namedRelationshipPayload = clarifyChild(message, memory?.lastSubject) || await answerListStatus(message, memory, clanId) || await handleNamedRelationshipExpression({ clanId, message: rephrase(message), forced: turn.forced });
    if (namedRelationshipPayload && res.locals.chatbotTurn.forced) res.locals.chatbotTurn.forced = null;
    if (namedRelationshipPayload?.needsClarification) await persistPendingFromPayload(turn, namedRelationshipPayload, message);
    // Yêu cầu tạo sự kiện/lời nhắc ("nhắc tôi giỗ ông nội 15/3 âm lịch"): dựng bản nháp để người dùng bấm lưu.
    // Giỗ/sinh nhật của một người và sửa/xóa lịch cần tra gia phả nên đây là hàm async; có thể đã hỏi lại chọn người (res đã gửi).
    const eventDraftPayload = namedRelationshipPayload ? null
        : await buildEventCommandPayload(message, { res, clanId, currentMemberId, accountId, user: req.user });
    if (eventDraftPayload?.responded || res.headersSent) return;
    const ruleFastPath = namedRelationshipPayload || eventDraftPayload;
    const planning = ruleFastPath ? {
        plan: { intent: ruleFastPath.intent, confidence: ruleFastPath.confidence, entities: {} },
        planner: { source: namedRelationshipPayload ? 'rule_named_relationship' : 'rule_event_command', accepted: true, aiServerSkipped: true },
    } : await queryPlanner.planQuery({
        message,
        memory: memory || conversationMemory,
        userId: accountId || currentMemberId,
        clanId,
        currentMemberId,
        history: chatbotContext.history,
        userProfile: chatbotContext.userProfile,
        clanContext: {
            clan_name: chatbotContext.clanInfo?.clan_name,
            history: chatbotContext.clanInfo?.history,
            hall_address: chatbotContext.clanInfo?.hall_address,
        },
        forceAI: true,
    });
    const parsed = normalizePlannedEntities(planning.plan);
    const planner = planning.planner;
    timings.planMs = Date.now() - startedAt;
    const explicitTargetPersonId = toPositiveId(body.targetPersonId || body.target_person_id);
    if (explicitTargetPersonId && parsed.entities) {
        parsed.entities.targetPersonId = explicitTargetPersonId;
    }
    await storeChatbotMessage({
        conversationId,
        clanId,
        accountId,
        currentMemberId,
        role: 'user',
        message: rawMessage,
        intent: parsed.intent,
        confidence: parsed.confidence,
        metadata: { entities: parsed.entities, planner, ast: parsed.ast || null },
    }, req.user);
    return { namedRelationshipPayload, eventDraftPayload, parsed, planner };
}
