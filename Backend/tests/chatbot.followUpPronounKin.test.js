// Câu nối "Còn <quan hệ> <đại từ>?": thay đại từ bằng người vừa nhắc (thêm "của"), nhiều người cùng hợp thì hỏi lại.
const test = require('node:test');
const assert = require('node:assert');
const { rewritePronoun, replacePronounWith } = require('../src/modules/chatbot/conversationPronouns');
const { rewriteEllipsis } = require('../src/modules/chatbot/conversationFlowService');

const people = new Map([
    [3, { id: 3, display_name: 'Đinh Văn Hòa', gender: 1, generation: 2 }],
    [6, { id: 6, display_name: 'Trần Thị Lan', gender: 2, generation: 2 }],
    [7, { id: 7, display_name: 'Lê Thị Cúc', gender: 2, generation: 2 }],
    [14, { id: 14, display_name: 'Đinh Văn Lâm', gender: 1, generation: 3 }],
    [20, { id: 20, display_name: 'Ngô Thị Hoa', gender: 2, generation: 3 }],
    [101, { id: 101, display_name: 'Đinh Văn Quyết', gender: 1, generation: 4 }],
]);
const lookup = (id) => people.get(Number(id)) || null;
const self = { selfId: 101 };
const oneWife = {
    lastQuestion: 'Vợ của Đinh Văn Lâm là ai?', lastFocusText: 'Đinh Văn Lâm',
    lastSubject: { id: 14, name: 'Đinh Văn Lâm' }, lastAnswerPeople: [{ id: 20, name: 'Ngô Thị Hoa' }],
};
const twoWives = {
    lastQuestion: 'Vợ của Đinh Văn Hòa là ai?', lastFocusText: 'Đinh Văn Hòa',
    lastSubject: { id: 3, name: 'Đinh Văn Hòa' }, lastAnswerPeople: [{ id: 6, name: 'Trần Thị Lan' }, { id: 7, name: 'Lê Thị Cúc' }],
};
// Như chatbotAsk.resolveQuestion: câu lược thành câu đầy đủ rồi mới thay đại từ.
const follow = (message, memory) => rewritePronoun(rewriteEllipsis(message, memory)?.message || message, memory, lookup, self);

test('"Còn <quan hệ> <đại từ>?" thành câu hỏi quan hệ của người vừa nhắc, có "của"', () => {
    assert.strictEqual(follow('Còn anh trai cô ấy?', oneWife).message, 'anh trai của Ngô Thị Hoa là ai?');
    assert.strictEqual(follow('Còn mẹ ông ấy?', oneWife).message, 'mẹ của Đinh Văn Lâm là ai?');
    assert.strictEqual(follow('Còn chồng của bà ấy thì sao?', oneWife).message, 'chồng của Ngô Thị Hoa là ai?');
    assert.strictEqual(follow('Còn anh trai cô ấy?', oneWife).person.id, 20);
});

test('đại từ không đứng ngay sau cách gọi họ hàng thì không chèn "của"', () => {
    assert.strictEqual(rewritePronoun('Bà ấy sinh năm nào?', oneWife, lookup, self).message, 'Ngô Thị Hoa sinh năm nào?');
    assert.strictEqual(rewritePronoun('Vợ của ông ấy là ai?', oneWife, lookup, self).message, 'Vợ của Đinh Văn Lâm là ai?');
    assert.strictEqual(rewritePronoun('vo ong ay la ai', oneWife, lookup, self).message, 'vo cua Đinh Văn Lâm la ai');
});

test('lượt trước nhắc hai người cùng hợp đại từ: hỏi lại, không tự chọn', () => {
    const { clarify, message } = follow('Còn anh trai bà ấy?', twoWives);
    assert.strictEqual(message, undefined);
    assert.strictEqual(clarify.clarification.kind, 'pronoun_ambiguous');
    assert.deepStrictEqual(clarify.clarification.options.map((option) => option.id), [6, 7]);
    assert.match(clarify.clarification.question, /2 người hợp với “bà ấy”: Trần Thị Lan, Lê Thị Cúc/);
    assert.strictEqual(clarify.pending.message, 'anh trai bà ấy là ai?');
    assert.strictEqual(replacePronounWith(clarify.pending.message, clarify.pending.pronoun, 'Lê Thị Cúc'), 'anh trai của Lê Thị Cúc là ai?');
});

test('người được hỏi tới hợp đại từ thì vẫn là người đó, không hỏi lại', () => {
    assert.strictEqual(follow('Còn mẹ ông ấy?', twoWives).message, 'mẹ của Đinh Văn Hòa là ai?');
    const sons = { lastSubject: { id: 6, name: 'Trần Thị Lan' }, lastAnswerPeople: [{ id: 14, name: 'Đinh Văn Lâm' }, { id: 20, name: 'Ngô Thị Hoa' }] };
    assert.strictEqual(follow('Còn vợ ông ấy?', sons).message, 'vợ của Đinh Văn Lâm là ai?', 'chỉ một người trong câu trả lời hợp "ông ấy"');
});

test('chưa nhắc ai thì giữ hành vi cũ', () => {
    assert.strictEqual(follow('Còn anh trai cô ấy?', {}), null);
});
