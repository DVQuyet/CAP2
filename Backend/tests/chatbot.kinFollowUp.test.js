// Hỏi qua controller với gia phả Đinh giả, mỗi hội thoại dùng một phiên riêng.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e/ask');
const { rewriteEllipsis } = require('../src/modules/chatbot/conversationFlowService');

async function answer(question, session) {
    const { status, body } = await ask(question, session);
    assert.equal(status, 200);
    return body.answer;
}

for (const [i, question] of ['Còn chồng bả?', 'Chồng người vừa rồi thì sao?', 'Còn chồng bác gái ấy?'].entries()) {
    test(`câu nối “${question}” hỏi chồng, không lặp quan hệ vợ của lượt trước`, async () => {
        const session = `kin-pronoun-${i}`;
        assert.match(await answer('Vợ của Đinh Văn Lâm là ai?', session), /Ngô Thị Hoa/);
        assert.match(await answer(question, session), /chồng của Ngô Thị Hoa là: Đinh Văn Lâm/);
    });
}

test('đại từ đứng một mình vẫn kế thừa câu hỏi trước', () => {
    const memory = { lastQuestion: 'Đinh Văn Lâm sinh năm nào?', lastFocusText: 'Đinh Văn Lâm' };
    assert.equal(rewriteEllipsis('Còn người vừa rồi?', memory).message, 'người vừa rồi sinh năm nào?');
});
