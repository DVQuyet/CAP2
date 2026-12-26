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

for (const [i, pronoun] of ['ông vừa nhắc', 'anh lúc nãy'].entries()) {
    test(`“${pronoun}” vẫn chỉ người nam khi câu trả lời vừa nêu tên vợ`, async () => {
        const session = `recent-male-${i}`;
        await answer('Vợ của Đinh Văn Lâm là ai?', session);
        assert.match(await answer(`Còn mẹ ${pronoun}?`, session), /mẹ của Đinh Văn Lâm là: Hoàng Thị Nga/);
    });
}

test('“chị vừa rồi” giữ đúng người nữ sau khi hỏi chồng', async () => {
    const session = 'recent-female';
    await answer('Chồng của Ngô Thị Hoa là ai?', session);
    assert.match(await answer('Còn chồng chị vừa rồi?', session), /chồng của Ngô Thị Hoa là: Đinh Văn Lâm/);
});

test('“bà vừa rồi” khớp hai người thì hỏi lại và dùng lựa chọn cho quan hệ mới', async () => {
    const session = 'recent-wives';
    await answer('Vợ của Đinh Văn Hòa là ai?', session);
    assert.match(await answer('Còn chồng bà vừa rồi?', session), /2 người hợp với “bà vừa rồi”: Trần Thị Lan, Lê Thị Cúc/);
    assert.match(await answer('2', session), /chồng của Lê Thị Cúc là: Đinh Văn Hòa/);
});
