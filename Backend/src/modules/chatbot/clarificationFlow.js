// Luồng hỏi lại quanh một lượt chat: dựng câu chờ trả lời từ kết quả của handler, hiểu câu trả lời ở lượt sau,
// nhớ lựa chọn (cùng hội thoại: không hỏi lại cùng một từ; theo tài khoản: cách hiểu "chú năm" Nam/Bắc).
const { buildClarification, chooseOption } = require('./clarificationService');
const { detectEllipsis } = require('./conversationFlowService');
const { normalizeAccented, sentenceMode, stripAll, matchLevel } = require('./text/vietnameseText');
const {
    savePendingClarification,
    loadPendingClarification,
    clearPendingClarification,
    rememberClarificationChoice,
    recallClarificationChoices,
    setAccountPreference,
} = require('./conversationMemoryService');

const { getKinOrderContext } = require('./kinshipBirthOrder');
const { replacePronounWith } = require('./conversationPronouns');
const { correction, correctPending, isChoiceCorrection, numericChoice } = require('./conversationCorrection');
const { pendingAllowed } = require('./currentVisibility');
const { KIN_ORDER_PREFERENCE, rememberTermChoice, regionalKinOrderInterp, regionalTermChoice, regionalReadingNote } = require('./regionalChoice');

// Người được hỏi lại -> lựa chọn { id, label, hint, detail }; detail (mô tả đầy đủ) chỉ dùng để so khớp, không gửi cho client.
function personOption(candidate, hint = null) {
    const parts = [candidate.birthYear ? `sinh ${candidate.birthYear}` : null, candidate.generation ? `đời ${candidate.generation}` : null];
    return {
        id: candidate.id,
        label: candidate.name,
        hint: hint || parts.filter(Boolean).join(' · ') || null,
        detail: candidate.description || null,
    };
}

function optionsOf(pending) {
    if (Array.isArray(pending?.options) && pending.options.length) return pending.options;
    return (pending?.candidates || []).map((item) => personOption(item));
}

const subjectKey = (kind, subject) => (subject ? `${kind}:${normalizeAccented(subject)}` : null);
const termsKey = (terms) => `ambiguous_term:${[...terms].map(normalizeAccented).sort().join('|')}`;

// Câu chờ + phần `clarification` công khai cho body trả về.
function buildPending({ kind, intent, subject, message, question, options, extra = {} }) {
    return {
        pending: { kind, intent, subject: subject || null, message, options, candidates: [], ...extra },
        clarification: buildClarification({ kind, question, options }),
    };
}

// Câu trả lời trả thẳng từ handler (không qua res): từ mơ hồ hoặc tên trùng -> câu chờ ở lượt này, hoặc null.
function pendingFromPayload(payload, message) {
    if (!payload?.needsClarification) return null;
    if (payload.clarification?.kind === 'ambiguous_term' && Array.isArray(payload.clarification.options)) {
        const options = payload.clarification.options.map((option, index) => ({
            ...option,
            message: payload.suggestions?.[index]?.text || null,
            term: payload.clarificationTerms?.[index] || null,
        }));
        return { kind: 'ambiguous_term', intent: payload.intent, subject: null, message, options, termsKey: payload.clarificationTermsKey || null, candidates: [] };
    }
    if (payload.candidates?.length) {
        const candidates = payload.candidates;
        const options = candidates.map((item) => personOption(item));
        return { kind: 'ambiguous_person', intent: payload.intent, subject: payload.subject || null, message, options, candidates };
    }
    return null;
}

async function persistPendingFromPayload(turn, payload, message) {
    const pending = pendingFromPayload(payload, message);
    if (!pending) return null;
    turn.pending = pending;
    delete payload.clarificationTerms;
    delete payload.clarificationTermsKey;
    if (!payload.clarification) {
        payload.clarification = buildClarification({ kind: pending.kind, question: 'Bạn muốn hỏi người nào?', options: pending.options });
    }
    await savePendingClarification(turn, pending);
    return pending;
}

// Sau khi handler trả lời: lưu câu chờ của câu hỏi lại cách gọi (hoặc payload.persistChoice), và mở đầu câu trả lời bằng câu nói rõ cách đếm
// thứ bậc ("anh ba" chỉ một cách đếm có người, đặt ở askKinOrderClarification) nếu có.
async function settleTurnPayload(turn, payload, message) {
    if (payload?.clarification?.kind === 'ambiguous_term' || payload?.persistChoice) await persistPendingFromPayload(turn, payload, message);
    if (payload) delete payload.persistChoice;
    const note = getKinOrderContext()?.readingNote;
    if (note && typeof payload?.answer === 'string' && !payload.needsClarification && !payload.answer.startsWith(note)) {
        payload.answer = `${note} ${payload.answer}`;
    }
}

async function narrowPending(turn, pending, options, message, prompt) {
    const ids = new Set(options.map((item) => item.id));
    const candidates = (pending.candidates || []).filter((item) => ids.has(item.id));
    const narrowed = { ...pending, options, candidates };
    turn.pending = narrowed;
    await savePendingClarification(turn, narrowed);
    const question = prompt || (pending.kind === 'ambiguous_term' ? 'Ý bạn là cách gọi nào?' : 'Ý bạn là người nào?');
    const clarification = buildClarification({ kind: pending.kind, question, options });
    return { pending: narrowed, option: null, message, clarification };
}

function pickReply(answer, options) {
    const index = numericChoice(answer);
    if (index === null) return chooseOption(answer, options);
    const option = options[index - 1];
    return option ? { status: 'chosen', option, reason: 'selected_by_index' } : { status: 'invalid_index' };
}

// “Còn con dâu?” sau khi chọn con đầu: dùng câu hỏi đã có đủ tên và trường ngày/năm sinh.
function childReading(message, recent) {
    if (recent?.kind !== 'ambiguous_term' || recent.intent !== 'list_children') return null;
    const rest = detectEllipsis(message);
    if (!rest) return null;
    const term = normalizeAccented(rest) === 'con cả' ? 'con đầu' : rest;
    const plain = sentenceMode(term) === 'plain';
    const matches = recent.options.filter(({ label }) => {
        const level = matchLevel(term, label);
        return level === 1 || (plain && level > 0);
    });
    if (!matches.length) return null;
    if (matches.length > 1) return { status: 'ambiguous', options: matches };
    return { status: 'chosen', option: matches[0] };
}

// Lượt sau: hiểu câu trả lời (chip -> choiceId, số thứ tự, chữ có dấu, năm sinh) của câu đang chờ.
// Nhiều lựa chọn cùng khớp: trả clarification để hỏi tiếp. Không khớp: xử lý message như câu mới.
// Quyền xem đã đổi từ lúc hỏi: bỏ danh sách cũ, trả lời câu gốc từ đầu theo quyền hiện tại (restarted).
async function resolvePendingClarification({ turn, message, memory, choiceId, kinOrderContext }) {
    const active = await loadPendingClarification(turn);
    const recent = memory?.lastLookupChoice;
    const kind = (active || recent)?.kind;
    const change = !choiceId && (kind === 'ambiguous_person' || kind === 'ambiguous_term') ? correction(message) : null;
    const retry = isChoiceCorrection(change);
    const lastLookup = recent?.selectedMessage || recent?.message;
    const reading = !active && !choiceId && childReading(message, recent);
    const pending = active || ((retry || reading) && lastLookup === memory?.lastQuestion && recent);
    if (!pending) return { pending: null, option: null, message };
    const options = optionsOf(pending);
    let option = null;
    const picked = choiceId || change?.next === null ? null : reading || pickReply(change?.next || message, options);
    const retryMiss = retry && (!picked || picked.status === 'none');
    const revised = kind === 'ambiguous_person' && picked?.reason !== 'selected_by_index' && correctPending(change, pending, options);
    if ((choiceId || retryMiss || revised || picked?.status !== 'none') && !(await pendingAllowed(turn, pending))) {
        await clearPendingClarification(turn);
        return { pending, option: null, message: pending.message || message, restarted: true };
    }
    if (picked?.status === 'invalid_index') {
        const prompt = options.length === 1 ? 'Chỉ có một lựa chọn. Bạn có muốn chọn mục 1 không?'
            : `Số thứ tự chưa hợp lệ. Bạn hãy chọn từ 1 đến ${options.length}.`;
        return narrowPending(turn, pending, options, message, retry && kind === 'ambiguous_person' ? prompt + ' Ý bạn là người nào?' : prompt);
    }
    if (retryMiss) return narrowPending(turn, pending, options, message);
    if (revised) {
        await clearPendingClarification(turn);
        return { pending, option: null, message: revised.message, restarted: true };
    }
    if (choiceId) option = options.find((item) => Number(item.id) === Number(choiceId)) || null;
    else {
        if (picked.status === 'ambiguous') return narrowPending(turn, pending, picked.options, message);
        if (picked.status === 'chosen') option = picked.option;
    }
    await clearPendingClarification(turn);
    if (!option) return { pending, option: null, message };

    if (pending.kind === 'ambiguous_term') {
        if (pending.termsKey && option.term) await rememberTermChoice(turn, pending.termsKey, option.term);
        // Chỉ nhớ các câu tra cứu do bộ hỏi lại tạo. Gợi ý chứa tên người có thể đã cũ khi mở lại.
        if (options.length > 1 && options.every((item) => item.message)) {
            turn.lookupChoice = { ...pending, selectedMessage: option.message, options: options.map((item) => ({ ...item, hint: null })) };
        }
        return { pending, option, message: option.message || pending.message || message };
    }
    const asked = pending.message || message;
    if (pending.kinOrder && kinOrderContext) {
        // Chọn người đúng thứ bậc: hỏi lại câu gốc nhưng ghim đúng chú/bác/cô... đã chọn.
        Object.assign(kinOrderContext, { order: pending.kinOrder, interp: 'both', pinnedId: Number(option.id) });
        if (option.interps?.length === 1) await setAccountPreference(turn.accountId, KIN_ORDER_PREFERENCE, option.interps[0]);
    } else {
        // Đại từ không hợp ("cố ấy"): hỏi lại câu gốc với tên người đã chọn, ghim đúng người đó (trùng tên vẫn đúng).
        const subject = pending.pronoun ? option.label : pending.subject || null;
        turn.forced = { personId: Number(option.id), subject };
        if (pending.intent === 'relationship_expression' && !pending.pronoun) turn.lookupChoice = pending;
        rememberClarificationChoice(turn.memorySessionId, subjectKey('ambiguous_person', subject), { personId: Number(option.id), subject });
        if (pending.pronoun) return { pending, option, message: replacePronounWith(asked, pending.pronoun, option.label) };
    }
    return { pending, option, message: asked };
}

// Tên đã chọn trước đó trong hội thoại mà câu mới nhắc lại: coi như đã chọn, không hỏi lại.
function rememberedPersonFor(sessionId, message) {
    const choices = recallClarificationChoices(sessionId);
    const accented = normalizeAccented(message);
    const plain = sentenceMode(message) === 'plain' ? stripAll(accented) : null;
    for (const [key, choice] of Object.entries(choices)) {
        if (!key.startsWith('ambiguous_person:') || !choice?.personId || !choice.subject) continue;
        const subject = normalizeAccented(choice.subject);
        if (accented.includes(subject) || (plain && plain.includes(stripAll(subject)))) return choice;
    }
    return null;
}

// Từ mơ hồ đã chọn trước đó trong hội thoại (term thô như 'bà cố'), hoặc null.
function rememberedTerm(sessionId, terms) {
    const term = recallClarificationChoices(sessionId)[termsKey(terms)];
    return term && terms.includes(term) ? term : null;
}

// Cách hiểu "chú năm": theo vùng dòng họ ghi rõ trong genealogy_policy, rồi lựa chọn đã lưu theo tài khoản. 'south' | 'north' | null.
const preferredKinOrderInterp = (accountId, clanId = null) => regionalKinOrderInterp(clanId, accountId);

module.exports = {
    personOption,
    buildPending,
    pendingFromPayload,
    persistPendingFromPayload,
    settleTurnPayload,
    resolvePendingClarification,
    rememberedPersonFor,
    rememberedTerm,
    termsKey,
    preferredKinOrderInterp,
    regionalTermChoice,
    regionalReadingNote,
};
