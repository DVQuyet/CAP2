const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e/ask');

const father = 'Cha của Đinh Văn Hùng là ai?';
const lan = /mẹ của Đinh Văn Hùng là: Trần Thị Lan/;
const cuc = /mẹ của Đinh Văn Hùng là: Lê Thị Cúc/;

async function reply(session, message) {
    const { status, body } = await ask(message, session);
    assert.equal(status, 200);
    return body;
}

for (const [i, [question, choice, follow, expected]] of [
    [father, '1', 'Còn mẹ?', lan],
    [father, '2', 'Còn mẹ thì sao?'.normalize('NFD'), cuc],
    ['Cha của Hùng là ai?', '2', 'con me thi sao', cuc],
    ['Vợ của Đinh Văn Hùng là ai?', '2', 'Thế còn mẹ?', cuc],
].entries()) {
    test('Giữ đúng người khi chỉ đổi quan hệ: ' + question + ' → ' + choice + ' → ' + follow, async () => {
        const session = 'numeric-follow-' + i;
        assert.equal((await reply(session, question)).clarification.options.length, 2);
        assert.equal((await reply(session, choice)).intent, 'relationship_expression');
        assert.match((await reply(session, follow)).answer, expected);
        assert.match((await reply(session, 'Còn mẹ của Đinh Văn Nam?')).answer, /Ngô Thị Hoa/);
    });
}

test('Chọn lại rồi hỏi lược hai lần theo lựa chọn mới', async () => {
    const session = 'numeric-follow-retry';
    for (const text of [father, '2', 'Ý tôi là số 1']) await reply(session, text);
    assert.match((await reply(session, 'Còn mẹ?')).answer, lan);
    assert.match((await reply(session, 'Còn vợ?')).answer, /vợ của Đinh Văn Hùng là: Vũ Thị Thu/);
});
