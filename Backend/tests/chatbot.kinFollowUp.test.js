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

for (const [session, first, next, options, chosen] of [
    ['recent-neutral', 'Vợ của Đinh Văn Hòa là ai?', 'Còn chồng người vừa rồi?', /Trần Thị Lan, Lê Thị Cúc/, /chồng của Lê Thị Cúc là: Đinh Văn Hòa/],
    ['recent-sons', 'Đinh Văn Bình có mấy con?', 'Còn mẹ anh vừa nhắc?', /Đinh Văn Lâm, Đinh Văn Phúc/, /mẹ của Đinh Văn Phúc/],
]) {
    test(`“${next}” hỏi lại giữa các đáp án thay vì chọn người được hỏi lúc đầu`, async () => {
        assert.match(await answer(first, session), options);
        const clarification = await answer(next, session);
        assert.match(clarification, /2 người hợp với/);
        assert.match(clarification, options);
        assert.match(await answer('2', session), chosen);
    });
}

test('người được hỏi cũng có trong danh sách chỉ được tính một lần khi hỏi lại', () => {
    const { rewritePronoun } = require('../src/modules/chatbot/conversationPronouns');
    const subject = { id: 1, name: 'Vũ Minh' };
    const memory = { lastSubject: subject, lastAnswerPeople: [subject, { id: 2, name: 'Vũ An' }, subject] };
    const result = rewritePronoun('Mẹ người vừa rồi là ai?', memory);
    assert.deepEqual(result.clarify.clarification.options.map(({ id }) => id), [1, 2]);
    assert.equal(rewritePronoun('Mẹ người đó là ai?', memory).person.id, 1);
});

for (const [i, pronoun] of ['đứa bé ấy', 'nó', 'anh ấy'].entries()) {
    test(`“${pronoun}” sau danh sách hai con cần chọn con trước khi hỏi mẹ`, async () => {
        const session = `younger-sons-${i}`;
        await answer('Đinh Văn Bình có mấy con?', session);
        const clarification = await answer(`Còn mẹ ${pronoun}?`, session);
        assert.match(clarification, /2 người hợp với .*Đinh Văn Lâm, Đinh Văn Phúc/);
        assert.match(await answer('1', session), /mẹ của Đinh Văn Lâm là: Hoàng Thị Nga/);
    });
}

test('“chị ấy” sau danh sách con trai và con gái chỉ người con gái', async () => {
    const session = 'younger-daughter';
    assert.match(await answer('Đinh Công Thành có mấy con?', session), /Đinh Văn Hòa, Đinh Thị Mai, Đinh Văn Bình/);
    assert.match(await answer('Còn chồng chị ấy?', session), /chồng của Đinh Thị Mai là: Phạm Văn Đức/);
});

test('không đổi ưu tiên khi chưa rõ đời hoặc danh sách có người cùng đời', () => {
    const { rewritePronoun } = require('../src/modules/chatbot/conversationPronouns');
    for (const generation of [undefined, 2]) {
        const memory = {
            lastSubject: { id: 1, name: 'Trần Minh', gender: 1, generation: 2 },
            lastAnswerPeople: [{ id: 2, name: 'Trần Sơn', generation }, { id: 3, name: 'Trần Hải', generation: 3 }],
        };
        assert.equal(rewritePronoun('Mẹ anh ấy là ai?', memory).person.id, 1);
    }
});

for (const [i, pronoun] of ['cô này', 'chị kia', 'cô kia'.normalize('NFD'), 'dì này'].entries()) {
    test(`“${pronoun}” chỉ đúng người nữ trong lượt hỏi vợ`, async () => {
        const session = `demonstrative-wife-${i}`;
        await answer('Vợ của Đinh Văn Lâm là ai?', session);
        assert.match(await answer(`Còn chồng ${pronoun}?`, session), /chồng của Ngô Thị Hoa là: Đinh Văn Lâm/);
    });
}

test('“chú này” chỉ người nam dù câu trả lời vừa nêu người vợ', async () => {
    const session = 'demonstrative-man';
    await answer('Vợ của Đinh Văn Lâm là ai?', session);
    assert.match(await answer('Còn mẹ chú này?', session), /mẹ của Đinh Văn Lâm là: Hoàng Thị Nga/);
});

for (const [i, [question, expected]] of [
    ['Còn chồng cô vừa nhắc?', /chồng của Ngô Thị Hoa là: Đinh Văn Lâm/],
    ['Còn mẹ chú hồi nãy?', /mẹ của Đinh Văn Lâm là: Hoàng Thị Nga/],
    ['Còn chồng bác gái vừa nói đến?', /chồng của Ngô Thị Hoa là: Đinh Văn Lâm/],
].entries()) {
    test(`giữ đúng quan hệ và giới tính trong “${question}”`, async () => {
        const session = `recent-title-${i}`;
        await answer('Vợ của Đinh Văn Lâm là ai?', session);
        assert.match(await answer(question, session), expected);
    });
}
