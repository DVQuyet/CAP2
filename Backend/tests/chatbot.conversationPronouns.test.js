// L13: đại từ và câu nối trong hội thoại, viết bằng mẫu có dấu (không cần DB).
const test = require('node:test');
const assert = require('assert');
const { findPronoun, rewritePronoun } = require('../src/modules/chatbot/conversationPronouns');
const flow = require('../src/modules/chatbot/conversationFlowService');
const { resolveCoreference } = require('../src/modules/chatbot/coreferenceResolver');

const people = new Map([
    [1, { id: 1, display_name: 'Đinh Công Thành', gender: 1, generation: 1 }],
    [14, { id: 14, display_name: 'Đinh Văn Lâm', gender: 1, generation: 3 }],
    [20, { id: 20, display_name: 'Ngô Thị Hoa', gender: 2, generation: 3 }],
    [101, { id: 101, display_name: 'Đinh Văn Quyết', gender: 1, generation: 4 }],
]);
const lookup = (id) => people.get(Number(id)) || null;
const aboutLam = { lastSubject: { id: 14, name: 'Đinh Văn Lâm' }, lastAnswerPeople: [] };
const aboutHoa = { lastSubject: { id: 20, name: 'Ngô Thị Hoa' }, lastAnswerPeople: [] };
const aboutThanh = { lastSubject: { id: 1, name: 'Đinh Công Thành' }, lastAnswerPeople: [] };
const self = { selfId: 101 };

test('nhận các đại từ có dấu; "ông nội", "họ Đinh" không phải đại từ', () => {
    for (const [text, found] of [
        ['Vợ của ông ấy là ai?', 'ông ấy'], ['Cụ ấy mất năm nào?', 'Cụ ấy'], ['Anh ấy sinh năm nào?', 'Anh ấy'],
        ['Chị ấy ở đâu?', 'Chị ấy'], ['Người đó là ai?', 'Người đó'], ['Con của họ là ai?', 'họ'],
    ]) assert.strictEqual(findPronoun(text)?.text, found, text);
    assert.strictEqual(findPronoun('Ông nội tôi là ai?'), null);
    assert.strictEqual(findPronoun('Họ Đinh có bao nhiêu người?'), null);
    assert.strictEqual(findPronoun('Con của họ Đinh là ai?'), null);
});

test('"bà ấy" khác "ba ấy", "cô ấy" khác "cố ấy" trong câu có dấu', () => {
    assert.deepStrictEqual(findPronoun('Bà ấy sinh năm nào?').readings.map((r) => r.label), ['bà']);
    assert.deepStrictEqual(findPronoun('Ba ấy sinh năm nào?').readings.map((r) => r.label), ['ba (cha)']);
    assert.deepStrictEqual(findPronoun('Cô ấy là ai?').readings.map((r) => r.label), ['nữ']);
    assert.deepStrictEqual(findPronoun('Cố ấy là ai?').readings.map((r) => r.label), ['cố']);
    // Câu không dấu mang cả hai cách đọc.
    assert.deepStrictEqual(findPronoun('ba ay sinh nam nao').readings.map((r) => r.label).sort(), ['ba (cha)', 'bà']);
    assert.deepStrictEqual(findPronoun('co ay la ai').readings.map((r) => r.label).sort(), ['cố', 'nữ']);
});

test('đại từ hợp giới tính và đời thì thay bằng tên', () => {
    assert.strictEqual(rewritePronoun('Bà ấy sinh năm nào?', aboutHoa, lookup, self).message, 'Ngô Thị Hoa sinh năm nào?');
    assert.strictEqual(rewritePronoun('Ba ấy sinh năm nào?', aboutLam, lookup, self).message, 'Đinh Văn Lâm sinh năm nào?');
    assert.strictEqual(rewritePronoun('Cố ấy mất năm nào?', aboutThanh, lookup, self).message, 'Đinh Công Thành mất năm nào?');
    assert.strictEqual(rewritePronoun('Cô ấy sinh năm nào?', aboutHoa, lookup, self).message, 'Ngô Thị Hoa sinh năm nào?');
    assert.strictEqual(rewritePronoun('ba ay sinh nam nao', aboutHoa, lookup, self).message, 'Ngô Thị Hoa sinh nam nao');
    assert.strictEqual(rewritePronoun('Con của họ là ai?', aboutLam, lookup, self).message, 'Con của Đinh Văn Lâm là ai?');
});

test('đại từ không hợp người vừa nhắc thì hỏi lại, không đoán', () => {
    for (const [text, memory] of [
        ['Bà ấy sinh năm nào?', aboutLam], ['Ba ấy sinh năm nào?', aboutHoa],
        ['Cố ấy mất năm nào?', aboutLam], ['Cô ấy là ai?', aboutLam], ['Ông ấy là ai?', aboutHoa],
    ]) {
        const result = rewritePronoun(text, memory, lookup, self);
        assert.ok(result?.clarify, text);
        assert.strictEqual(result.clarify.clarification.kind, 'pronoun_mismatch');
        assert.match(result.clarify.clarification.question, /không hợp cách gọi/);
    }
    assert.strictEqual(rewritePronoun('Bà ấy là ai?', {}, lookup, self), null, 'chưa nhắc ai: để bước sau hỏi lại');
});

test('câu nối: "còn vợ thì sao", "vậy …", "thế còn …"', () => {
    const afterName = { lastSubject: { id: 14, name: 'Đinh Văn Lâm' }, lastQuestion: 'Đinh Văn Lâm sinh năm nào?', lastFocusText: 'Đinh Văn Lâm' };
    const afterRelation = { ...afterName, lastQuestion: 'Con của Đinh Văn Lâm là ai?' };
    assert.strictEqual(flow.rewriteEllipsis('Còn vợ thì sao?', afterName).message, 'vợ của Đinh Văn Lâm sinh năm nào?', 'giữ phần hỏi của câu trước');
    assert.strictEqual(flow.rewriteEllipsis('Còn vợ thì sao?', { ...afterName, lastQuestion: 'Đinh Văn Lâm là ai?' }).message, 'vợ của Đinh Văn Lâm là ai?');
    assert.strictEqual(flow.rewriteEllipsis('Còn vợ thì sao?', afterRelation).message, 'vợ của Đinh Văn Lâm là ai?');
    assert.strictEqual(flow.rewriteEllipsis('Vậy con của ông ấy là ai?', afterName).message, 'con của ông ấy là ai?');
    assert.strictEqual(flow.rewriteEllipsis('Thế còn Đinh Văn Bình?', afterRelation).message, 'Con của Đinh Văn Bình là ai?');
    assert.strictEqual(flow.rewriteEllipsis('Thế còn bà nội?', { lastQuestion: 'Ông nội tôi là ai?', lastFocusText: 'Ông nội' }).message, 'bà nội tôi là ai?');
    assert.strictEqual(flow.rewriteEllipsis('Thế hệ của tôi là đời nào?', afterName), null, '"thế hệ" không phải từ nối');
    assert.strictEqual(flow.rewriteEllipsis('Còn sống không?', afterName), null);
});

test('coreferenceResolver nhận đại từ qua mẫu có dấu', () => {
    const memory = { lastMentionedPersonId: 14, lastMentionedPersonName: 'Đinh Văn Lâm' };
    const context = { peopleById: people };
    assert.strictEqual(resolveCoreference('Con của ông ấy là ai?', memory, context).resolved, true);
    assert.strictEqual(resolveCoreference('Họ Đinh có bao nhiêu người?', memory, context).reason, 'no_coreference_term');
});

test('bộ nhớ giữ người ở lượt cũ hơn: "ông ấy" vẫn là ông Lâm sau một lượt chỉ nhắc bà Hoa', () => {
    const { updateConversationMemory, getConversationMemory } = require('../src/modules/chatbot/conversationMemoryService');
    const session = `pronoun-earlier-${Date.now()}`;
    updateConversationMemory(session, { lastSubject: { id: 14, name: 'Đinh Văn Lâm' }, lastAnswerPeople: [{ id: 20, name: 'Ngô Thị Hoa' }] });
    updateConversationMemory(session, { lastSubject: { id: 20, name: 'Ngô Thị Hoa' }, lastAnswerPeople: [{ id: 20, name: 'Ngô Thị Hoa' }] });
    const memory = getConversationMemory(session);
    assert.deepStrictEqual(memory.earlierPeople, [{ id: 14, name: 'Đinh Văn Lâm' }], 'không lặp người của lượt mới');
    assert.strictEqual(rewritePronoun('Con của ông ấy là ai?', memory, lookup, self).message, 'Con của Đinh Văn Lâm là ai?');
    assert.strictEqual(rewritePronoun('Bà ấy sinh năm nào?', memory, lookup, self).message, 'Ngô Thị Hoa sinh năm nào?', 'lượt gần nhất vẫn ưu tiên');
    updateConversationMemory(session, { lastQuestion: 'x' });
    assert.deepStrictEqual(getConversationMemory(session).earlierPeople, [{ id: 14, name: 'Đinh Văn Lâm' }], 'lượt không ghi người: giữ nguyên');
});
