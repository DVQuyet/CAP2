// Câu trả lời "hỏi lại" gửi thẳng qua res: trùng người (ambiguityResponse) và thứ bậc Nam/Bắc (askKinOrderClarification).
// Chuyển nguyên từ chatbotController.js; storeTurnAnswer (lưu lịch sử) do controller truyền vào.
const relationshipEngine = require('./relationshipEngine');
const { buildClarificationResponse } = require('./clarificationService');
const { savePendingClarification } = require('./conversationMemoryService');
const { personOption, buildPending, preferredKinOrderInterp } = require('./clarificationFlow');
const { withTreeFields } = require('./chatbotResponseMeta');
const { describePersonBrief, birthYearOf } = require('./chatbotFormat');
const { getKinOrderContext, filterByKinOrder, anchorsOfMatches } = require('./kinshipBirthOrder');
const { kinOrderReadingNote } = require('./text/lexicon/regionalSenses');
const { nearMatchAnswer } = require('./nearName');

function createClarificationResponses({ storeTurnAnswer }) {
    async function ambiguityResponse(res, intent, candidates, subject = null, clanId = null) {
        const clarification = buildClarificationResponse({
            candidates,
            reason: 'ambiguous_person',
            context: { intent, ...(subject ? { subject } : {}) },
        });
        // Mô tả từng người (đời, năm sinh, cha mẹ) để phân biệt người trùng tên.
        const graph = clanId ? await relationshipEngine.loadClanGraph(clanId).catch(() => null) : null;
        const described = clarification.candidates.map((candidate) => ({
            ...candidate,
            description: graph ? describePersonBrief(graph.people.get(Number(candidate.id)) || candidate, graph, relationshipEngine.personName) : null,
        }));
        if (graph) {
            clarification.answer = nearMatchAnswer({ subject, candidates, labels: described.map((item) => item.description || item.name) })
                || `Có ${described.length} người khớp với "${subject || 'người này'}": ${described.map((item, index) => `${index + 1}. ${item.description || item.name}`).join('; ')}. Bạn muốn hỏi người nào? (bấm chọn hoặc trả lời số thứ tự)`;
        }
        const turn = res?.locals?.chatbotTurn;
        const slim = described.map(({ id, name, generation, birthYear, description }) => ({ id, name, generation, birthYear, description }));
        const { pending, clarification: shared } = buildPending({
            kind: 'ambiguous_person', intent, subject, message: turn?.message, question: 'Bạn muốn hỏi người nào?',
            options: slim.map((item) => personOption(item)),
        });
        if (turn) {
            turn.pending = { ...pending, candidates: slim };
            await savePendingClarification(turn, turn.pending);
        }
        const body = {
            success: false,
            code: 'AMBIGUOUS_PERSON',
            intent,
            answer: clarification.answer,
            needsClarification: true,
            reason: clarification.reason,
            candidates: described.map((candidate) => ({
                ...candidate,
                confidence: Number(candidates.find((person) => Number(person.id) === Number(candidate.id))?.score || 0),
            })),
            pendingClarification: clarification.pendingClarification,
            clarification: shared,
        };
        Object.assign(body, withTreeFields(body));
        body.messageId = await storeTurnAnswer(res, body);
        return res.status(200).json(body);
    }

    // Thứ bậc bằng số ("chú năm") mơ hồ giữa cách đếm Nam Bộ (hai = thứ 1) và Bắc Bộ (hai = thứ 2):
    // chỉ hỏi lại khi dữ liệu cho hai cách hiểu ra hai nhóm người khác nhau; một cách hiểu duy nhất có người thì trả lời luôn.
    async function askKinOrderClarification({ res, clanId, currentMemberId, message }) {
        const ctx = getKinOrderContext();
        const order = ctx?.order;
        if (!order || order.kind !== 'num' || ctx.interp !== 'both' || ctx.pinnedId || !currentMemberId) return null;
        // Dòng họ ghi rõ vùng, hoặc người dùng đã chọn cách hiểu Nam/Bắc ở lần trước (lưu theo tài khoản): không hỏi lại.
        const preferred = await preferredKinOrderInterp(res?.locals?.chatbotTurn?.accountId, clanId);
        if (preferred) {
            ctx.interp = preferred;
            return null;
        }
        const graph = await relationshipEngine.loadClanGraph(clanId);
        const found = await relationshipEngine.findPeopleByKinshipTerm(currentMemberId, order.kin, { clanId, skipKinOrder: true });
        const pick = (interp) => anchorsOfMatches(graph, order.kin, filterByKinOrder(graph, order.kin, found, order, { interp }));
        const south = pick('south');
        const north = pick('north');
        if (!south.length || !north.length) {
            // Chỉ một cách hiểu có người: dùng cách đó. Không cách nào có người: để luồng thường báo "chưa thấy".
            if (south.length) ctx.interp = 'south';
            else if (north.length) ctx.interp = 'north';
            ctx.readingNote = kinOrderReadingNote(order, ctx.interp); // nói rõ cách đếm ở đầu câu trả lời
            return null;
        }
        const southIds = new Set(south.map((item) => Number(item.person.id)));
        if (north.length === south.length && north.every((item) => southIds.has(Number(item.person.id)))) return null;

        const merged = new Map();
        [...south, ...north].forEach((item) => merged.set(Number(item.person.id), item));
        const candidates = [...merged.values()];
        const wordLabel = `${order.kin} ${order.word}`;
        const described = candidates.map((item) => {
            const brief = describePersonBrief(item.person, graph, relationshipEngine.personName);
            // Thím/mợ/dượng: người được chọn là chú/cậu/cô/dì có thứ bậc, người được hỏi là vợ/chồng của họ.
            const owner = { thím: 'vợ', mợ: 'vợ', dượng: 'chồng' }[order.kin];
            return { person: item.person, description: `${owner ? `${owner} của ` : ''}${brief} - con thứ ${item.rank}/${item.size} trong gia đình` };
        });
        const clarification = buildClarificationResponse({
            candidates: candidates.map((item) => item.person),
            reason: 'ambiguous_birth_order',
            context: { intent: 'kinship_birth_order', subject: wordLabel },
        });
        clarification.answer = `Cách gọi "${wordLabel}" khác nhau theo vùng (miền Nam "${order.word}" là con thứ ${order.n}, miền Bắc là con thứ ${order.n + 1}), nên có ${described.length} người: ${described.map((item, index) => `${index + 1}. ${item.description}`).join('; ')}. Bạn muốn hỏi người nào? (bấm chọn hoặc trả lời số thứ tự)`;
        const turn = res?.locals?.chatbotTurn;
        const pendingCandidates = described.map((item) => ({
            id: item.person.id,
            name: relationshipEngine.personName(item.person),
            generation: item.person.generation || null,
            birthYear: birthYearOf(item.person),
            description: item.description,
        }));
        const southIdsNow = new Set(south.map((entry) => Number(entry.person.id)));
        const northIdsNow = new Set(north.map((entry) => Number(entry.person.id)));
        const options = described.map((item, index) => ({
            ...personOption(pendingCandidates[index], `con thứ ${candidates[index].rank}/${candidates[index].size}`),
            interps: [southIdsNow.has(Number(item.person.id)) ? 'south' : null, northIdsNow.has(Number(item.person.id)) ? 'north' : null].filter(Boolean),
        }));
        const { pending, clarification: shared } = buildPending({
            kind: 'ambiguous_birth_order', intent: 'kinship_birth_order', subject: wordLabel, message,
            question: 'Bạn muốn hỏi người nào?', options, extra: { kinOrder: order },
        });
        if (turn) {
            turn.pending = { ...pending, candidates: pendingCandidates };
            await savePendingClarification(turn, turn.pending);
        }
        const body = {
            success: false,
            code: 'AMBIGUOUS_BIRTH_ORDER',
            intent: 'kinship_birth_order',
            answer: clarification.answer,
            needsClarification: true,
            reason: clarification.reason,
            candidates: pendingCandidates,
            pendingClarification: { ...clarification.pendingClarification, candidates: pendingCandidates },
            clarification: shared,
        };
        Object.assign(body, withTreeFields(body));
        body.messageId = await storeTurnAnswer(res, body);
        return res.status(200).json(body);
    }

    // Hỏi lại đã có lựa chọn. persist: lưu câu chờ ở lượt này (vd đại từ không hợp: chọn "1" ở lượt sau trả lời câu gốc).
    async function narrowedResponse(res, { pending, clarification, persist = false }) {
        const turn = res?.locals?.chatbotTurn;
        if (persist && turn && pending?.options?.length) {
            turn.pending = pending;
            await savePendingClarification(turn, pending);
        }
        const lines = clarification.options.map(({ label, hint }, index) =>
            `${index + 1}. ${label}${hint ? ` (${hint})` : ''}`);
        const body = withTreeFields({
            success: false, code: clarification.kind.toUpperCase(), needsClarification: true,
            intent: pending.intent, clarification, answer: [clarification.question, ...lines].join('\n'),
        });
        body.messageId = await storeTurnAnswer(res, body);
        return res.status(200).json(body);
    }

    return { ambiguityResponse, askKinOrderClarification, narrowedResponse };
}

module.exports = { createClarificationResponses };
