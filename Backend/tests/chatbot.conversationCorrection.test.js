const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e/ask');

const wife = 'Vợ của Đinh Văn Hùng là ai?';
const first = /vợ của Đinh Văn Hùng là: Vũ Thị Thu/;
const second = /chưa có thông tin vợ của Đinh Văn Hùng/;
const both = /2 người tên "Đinh Văn Hùng"/;

async function dialogue(session, ...turns) {
    for (const [question, expected] of turns) {
        const { status, body } = await ask(question, session);
        assert.equal(status, 200);
        assert.match(body.answer, expected, question + ' → ' + body.answer);
    }
}

for (const [i, [reply, answer]] of [
    ['Không phải người sinh 1960, mà là người sinh 1965', second],
    ['Không phải người sinh 1965, là người sinh 1960', first],
    ['Ý tôi là người thứ hai'.normalize('NFD'), second],
    ['khong phai so 2 ma la so 1', first],
].entries()) {
    test('Chọn đúng phần đính chính: ' + reply, () =>
        dialogue('correct-pending-' + i, [wife, both], [reply, answer]));
}

test('Không dùng năm bị phủ định để chọn người, vẫn cho chọn tiếp', async () => {
    const session = 'reject-pending-year';
    await dialogue(session, [wife, both]);
    const { body } = await ask('Không phải người sinh 1960', session);
    assert.equal(body.clarification?.options.length, 2);
    await dialogue(session, ['2', second]);
});
