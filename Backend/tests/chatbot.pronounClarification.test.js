// Hỏi lại vì đại từ không hợp (PRONOUN_MISMATCH): chip chọn người trong bộ nhớ hội thoại, lượt sau trả lời câu gốc.
const test = require('node:test');
const assert = require('node:assert');
const { rewritePronoun, replacePronounWith } = require('../src/modules/chatbot/conversationPronouns');
const memoryService = require('../src/modules/chatbot/conversationMemoryService');
const { createClarificationResponses } = require('../src/modules/chatbot/clarificationResponses');
const flow = require('../src/modules/chatbot/clarificationFlow');

const people = new Map([
    [14, { id: 14, display_name: 'Đinh Văn Lâm', gender: 1, generation: 3 }],
    [20, { id: 20, display_name: 'Ngô Thị Hoa', gender: 2, generation: 3 }],
    [30, { id: 30, display_name: 'Đinh Văn Nam', gender: 1, generation: 4 }],
    [101, { id: 101, display_name: 'Đinh Văn Quyết', gender: 1, generation: 4 }],
]);
const lookup = (id) => people.get(Number(id)) || null;
const memory = {
    lastSubject: { id: 14, name: 'Đinh Văn Lâm' },
    lastAnswerPeople: [{ id: 30, name: 'Đinh Văn Nam' }, { id: 14, name: 'Đinh Văn Lâm' }],
    earlierPeople: [{ id: 20, name: 'Ngô Thị Hoa' }],
};
const fakeRes = (turn) => ({ locals: { chatbotTurn: turn }, statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

test('đại từ không hợp: lựa chọn chỉ là người đã có trong bộ nhớ hội thoại, không trùng, dạng { id, label, hint }', () => {
    const { clarify } = rewritePronoun('Cố ấy sinh năm nào?', memory, lookup, { selfId: 101 });
    assert.strictEqual(clarify.clarification.kind, 'pronoun_mismatch');
    assert.deepStrictEqual(clarify.clarification.options, [
        { id: 14, label: 'Đinh Văn Lâm', hint: 'nam, đời 3' },
        { id: 30, label: 'Đinh Văn Nam', hint: 'nam, đời 4' },
        { id: 20, label: 'Ngô Thị Hoa', hint: 'nữ, đời 3' },
    ]);
    assert.strictEqual(clarify.persist, true);
    assert.strictEqual(clarify.pending.kind, 'ambiguous_person');
    assert.strictEqual(clarify.pending.message, 'Cố ấy sinh năm nào?');
    assert.deepStrictEqual(clarify.pending.pronoun, { text: 'Cố ấy', start: 0, end: 5 });
});

test('thay đại từ trong câu gốc bằng tên đã chọn', () => {
    assert.strictEqual(replacePronounWith('Vợ của cố ấy là ai?', { text: 'cố ấy', start: 7, end: 12 }, 'Đinh Văn Lâm'), 'Vợ của Đinh Văn Lâm là ai?');
    assert.strictEqual(replacePronounWith('Vợ của cố ấy là ai?', { text: 'cố ấy', start: 0, end: 5 }, 'Đinh Văn Lâm'), 'Vợ của Đinh Văn Lâm là ai?', 'chỗ cũ lệch thì tìm lại');
});

test('lượt sau chọn "1" hoặc bấm chip: trả lời câu gốc với người đã chọn và ghim đúng người', async () => {
    memoryService.setClarificationRepository(null);
    const responses = createClarificationResponses({ storeTurnAnswer: async () => 5 });
    const turn = { memorySessionId: `pronoun-chip-${Date.now()}`, accountId: 9, forced: null, pending: null };
    const res = fakeRes(turn);
    await responses.narrowedResponse(res, rewritePronoun('Cố ấy sinh năm nào?', memory, lookup, { selfId: 101 }).clarify);
    assert.strictEqual(res.body.code, 'PRONOUN_MISMATCH');
    assert.match(res.body.answer, /1\. Đinh Văn Lâm \(nam, đời 3\)/);

    const next = { memorySessionId: turn.memorySessionId, accountId: 9, forced: null };
    const byNumber = await flow.resolvePendingClarification({ turn: next, message: '1' });
    assert.strictEqual(byNumber.message, 'Đinh Văn Lâm sinh năm nào?');
    assert.deepStrictEqual(next.forced, { personId: 14, subject: 'Đinh Văn Lâm' });

    await responses.narrowedResponse(fakeRes(turn), rewritePronoun('Cố ấy sinh năm nào?', memory, lookup, { selfId: 101 }).clarify);
    const byChip = await flow.resolvePendingClarification({ turn: { ...next, forced: null }, message: 'Ngô Thị Hoa', choiceId: 20 });
    assert.strictEqual(byChip.message, 'Ngô Thị Hoa sinh năm nào?');

    await responses.narrowedResponse(fakeRes(turn), rewritePronoun('Cố ấy sinh năm nào?', memory, lookup, { selfId: 101 }).clarify);
    const other = await flow.resolvePendingClarification({ turn: { ...next, forced: null }, message: 'Gia phả có bao nhiêu người?' });
    assert.strictEqual(other.option, null, 'câu mới không phải lựa chọn: xử lý như câu mới');
    assert.strictEqual(other.message, 'Gia phả có bao nhiêu người?');
});
