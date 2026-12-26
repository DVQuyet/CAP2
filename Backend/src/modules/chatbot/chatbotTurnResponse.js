const { storeChatbotMessage, maybeGenerateConversationTitle } = require('./chatbotHistoryStore');
const { buildUnknownAnswer, publicRelationPayload, followUpSuggestions } = require('./chatbotReplies');
const { listToRemember } = require('./listFollowUp');
const { withTreeFields, fallbackFlag } = require('./chatbotResponseMeta');
const { settleTurnPayload } = require('./clarificationFlow');
const { findFocusText } = require('./conversationFlowService');
const { updateConversationMemory } = require('./conversationMemoryService');
const { canAccessRelationship, restrictedAnswer, filterEvidenceByPermission } = require('./permissionAwareResponseService');
const relationshipEngine = require('./relationshipEngine');
const { withPathDetails } = require('./relationPathDetails');

function memoryPatchFromResponse(responsePayload) {
    if (!responsePayload?.success) return null;

    let person = responsePayload.targetPerson || null;
    if (!person && Array.isArray(responsePayload.people) && responsePayload.people.length === 1) {
        person = responsePayload.people[0];
    }
    if (!person?.id) return null;

    return {
        lastMentionedPersonId: person.id,
        lastMentionedPersonName: person.name || null,
        lastRelationshipLabel: responsePayload.relationshipLabel || null,
        lastRelationshipPath: responsePayload.relationshipPath || null,
        lastPathNodes: responsePayload.pathNodes || null,
        lastEvidence: responsePayload.evidence || null,
        currentFocusMember: person,
        mentionedMembers: [person],
        recentEntities: [person],
        lastRelationQuery: {
            intent: responsePayload.intent,
            relationshipLabel: responsePayload.relationshipLabel || null,
            relationshipPath: responsePayload.relationshipPath || null,
            pathNodes: responsePayload.pathNodes || null,
            evidence: responsePayload.evidence || null,
        },
    };
}

async function applyPermissionFilterToResponse(responsePayload, { clanId, viewer }) {
    if (!responsePayload?.success || (!responsePayload.evidence && !responsePayload.sourcePerson && !responsePayload.targetPerson)) {
        return responsePayload;
    }

    const graph = await relationshipEngine.loadClanGraph(clanId).catch(() => null);
    if (!graph) return responsePayload;

    const sourcePerson = graph.people.get(Number(responsePayload.sourcePerson?.id));
    const targetPerson = graph.people.get(Number(responsePayload.targetPerson?.id));
    if (sourcePerson && targetPerson) {
        const access = canAccessRelationship({ sourcePerson, targetPerson, viewer });
        if (!access.allowed) {
            return {
                ...restrictedAnswer(access.reason),
                intent: responsePayload.intent,
                confidence: 0,
            };
        }
    }

    const filterEvidence = (evidence) => filterEvidenceByPermission({ evidence, viewer, graph });
    const nextPayload = responsePayload.evidence
        ? { ...responsePayload, evidence: filterEvidence(responsePayload.evidence) }
        : responsePayload;

    if (Array.isArray(nextPayload.people)) {
        return {
            ...nextPayload,
            people: nextPayload.people.map((item) => item.evidence
                ? { ...item, evidence: filterEvidence(item.evidence) }
                : item),
        };
    }

    return nextPayload;
}

async function finishAnswer(context, message, { parsed, planner }, responsePayload) {
    const { req, res, turn, clanId, accountId, currentMemberId, timings, startedAt, conversationId } = context;
    // Handler không trả gì và cũng chưa tự gửi phản hồi: trả câu "chưa hiểu" thay vì để yêu cầu treo.
    if (!responsePayload && !res.headersSent) responsePayload = { success: true, intent: 'unknown', answer: buildUnknownAnswer(message), confidence: parsed.confidence, planner };
    await settleTurnPayload(turn, responsePayload, message); // câu chờ cách gọi; câu nói rõ cách đếm thứ bậc
    if (!responsePayload || res.headersSent) return;
    if (!responsePayload.planner) responsePayload.planner = planner;
    timings.totalMs = Date.now() - startedAt;
    responsePayload.timings = timings;
    // Ghi lại câu trả lời chậm (không ghi nội dung câu hỏi) để theo dõi p95.
    if (timings.totalMs > Number(process.env.CHATBOT_SLOW_MS || 3000)) {
        console.warn('chatbot slow answer', { intent: parsed.intent, planner: planner?.source, ...timings });
    }
    if (!responsePayload.source && responsePayload.relationshipPath) responsePayload.source = 'rule_engine';

    const viewer = { id: accountId, clanId, role: req.user?.role_name || req.user?.role };
    responsePayload = await applyPermissionFilterToResponse(responsePayload, { clanId, viewer });
    responsePayload = await withPathDetails(responsePayload, { clanId, viewer, viewerId: currentMemberId });

    responsePayload = withTreeFields(responsePayload, { currentMemberId });
    const turnInfo = await rememberAnswer(context, message, parsed, responsePayload);

    // Cờ để thống kê câu bot chưa hiểu (intent 'unknown' hoặc phải nhờ LLM lập kế hoạch): xem scripts/chatbot-unknown-report.js.
    const fallback = fallbackFlag({ intent: responsePayload.intent, plannerSource: planner?.source });
    responsePayload.messageId = await storeChatbotMessage({
        conversationId,
        clanId,
        accountId,
        currentMemberId,
        role: 'assistant',
        message: responsePayload.answer,
        intent: responsePayload.intent,
        confidence: responsePayload.confidence,
        metadata: { ...responsePayload, turn: turnInfo, ...(fallback ? { fallback } : {}) },
    }, req.user);

    if (conversationId) {
        // Đặt tiêu đề chạy nền để không làm chậm câu trả lời.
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

    return res.json(publicRelationPayload(responsePayload));
}

async function rememberAnswer(context, message, parsed, responsePayload) {
    const { res, clanId, currentMemberId, accountId, memorySessionId, rawMessage } = context;
    const memoryPatch = memoryPatchFromResponse(responsePayload);
    if (memoryPatch) {
        updateConversationMemory(memorySessionId, {
            userId: accountId || currentMemberId,
            clanId,
            ...memoryPatch,
        });
    }
    // Người được hỏi tới (để hiểu "ông ấy", "thế còn X") và người trong câu trả lời.
    const singlePerson = Array.isArray(responsePayload.people) && responsePayload.people.length === 1 ? responsePayload.people[0] : null;
    const subjectPerson = responsePayload.subjectPerson
        || responsePayload.person
        || (responsePayload.sourcePerson && Number(responsePayload.sourcePerson.id) !== Number(currentMemberId) ? responsePayload.sourcePerson : null)
        || responsePayload.targetPerson
        || singlePerson
        || null;
    const subject = subjectPerson?.id ? { id: Number(subjectPerson.id), name: subjectPerson.name || null } : null;
    const answerPeople = (responsePayload.people || []).filter((item) => item?.id).slice(0, 10).map((item) => ({ id: Number(item.id), name: item.name || null }));
    const entityNames = Array.isArray(parsed.entities) ? parsed.entities : [].concat(parsed.entities?.targetName || []);
    const focusText = findFocusText(message, [subjectPerson?.name, ...entityNames, parsed.entities?.kinshipTerm]);
    const turnInfo = { question: message, rawQuestion: rawMessage, focusText, subject, answerPeople, pending: res.locals.chatbotTurn.pending || null };
    updateConversationMemory(memorySessionId, {
        lastQuestion: message,
        lastFocusText: focusText,
        lastLookupChoice: subject && !turnInfo.pending ? res.locals.chatbotTurn.lookupChoice || null : null,
        lastSubject: subject,
        lastAnswerPeople: answerPeople,
        ...listToRemember(responsePayload.intent, parsed.entities, answerPeople),
    });
    if (subjectPerson?.id && !(Array.isArray(responsePayload.suggestions) && responsePayload.suggestions.length) && !responsePayload.needsClarification) {
        const suggestionGraph = await relationshipEngine.loadClanGraph(clanId).catch(() => null);
        responsePayload.suggestions = followUpSuggestions(subjectPerson, suggestionGraph, message);
    }
    return turnInfo;
}

module.exports = { finishAnswer };
