const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e/ask');

async function askAboutChildren(session, question) {
    const first = await ask('Vũ Thị Thu có mấy con?'.normalize('NFD'), session);
    assert.match(first.body.answer, /Đinh Văn Quyết, Đinh Thị Linh/);
    const next = await ask(question, session);
    assert.equal(next.status, 200);
    return next.body.answer;
}

for (const [i, [reference, expected]] of [
    ['cậu bé ấy', /mẹ của Đinh Văn Quyết là: Vũ Thị Thu/],
    ['cô bé đó'.normalize('NFD'), /mẹ của Đinh Thị Linh là: Vũ Thị Thu/],
    ['bé gái ấy', /mẹ của Đinh Thị Linh là: Vũ Thị Thu/],
    ['bé trai đó', /mẹ của Đinh Văn Quyết là: Vũ Thị Thu/],
].entries()) {
    test(`“${reference}” chọn đúng con giữa một trai và một gái`, async () => {
        assert.match(await askAboutChildren(`child-gender-${i}`, `Còn mẹ ${reference}?`), expected);
    });
}

for (const [i, [reference, expected]] of [
    ['cậu bé kia', /mẹ của Đinh Văn Quyết là: Vũ Thị Thu/],
    ['cô bé này', /mẹ của Đinh Thị Linh là: Vũ Thị Thu/],
].entries()) {
    test(`“${reference}” chỉ đúng người con khi dùng này/kia`, async () => {
        assert.match(await askAboutChildren(`child-demo-${i}`, `Còn mẹ ${reference}?`), expected);
    });
}

for (const [i, reference] of ['đứa bé này', 'cháu kia', 'đứa con này'].entries()) {
    test(`“${reference}” cần hỏi lại, sau đó nhận tên Quyết viết tách dấu`, async () => {
        const session = `child-choice-${i}`;
        const reply = await askAboutChildren(session, `Còn mẹ ${reference}?`);
        assert.match(reply, /2 người hợp với .*Đinh Văn Quyết, Đinh Thị Linh/);
        const choice = await ask('Quyết'.normalize('NFD'), session);
        assert.match(choice.body.answer, /mẹ của Đinh Văn Quyết là: Vũ Thị Thu/);
    });
}

test('“cô bé ấy” không tự chuyển sang mẹ khi chỉ vừa kể một con trai', async () => {
    const session = 'child-mismatch';
    const first = await ask('Ngô Thị Hoa có mấy con?', session);
    assert.match(first.body.answer, /1 con: Đinh Văn Nam/);
    const next = await ask('Còn mẹ cô bé ấy?', session);
    assert.match(next.body.answer, /Đinh Văn Nam .*không hợp cách gọi này/);
    assert.doesNotMatch(next.body.answer, /mẹ của Ngô Thị Hoa/);
    const choice = await ask('1', session);
    assert.match(choice.body.answer, /mẹ của Đinh Văn Nam là: Ngô Thị Hoa/);
});

test('“cậu bé đó” không chọn bố hay người ở lượt cũ khi chỉ vừa kể các con gái', () => {
    const { rewritePronoun } = require('../src/modules/chatbot/conversationPronouns');
    const memory = {
        lastSubject: { id: 1, name: 'Vũ Minh', gender: 1, generation: 2 },
        lastAnswerPeople: [{ id: 2, name: 'Vũ Hà', gender: 2, generation: 3 }, { id: 3, name: 'Vũ Hạ', gender: 2, generation: 3 }],
        earlierPeople: [{ id: 4, name: 'Vũ Hải', gender: 1, generation: 3 }],
    };
    const result = rewritePronoun('Mẹ cậu bé đó là ai?', memory);
    assert.equal(result.clarify?.clarification.kind, 'pronoun_mismatch');
    assert.deepEqual(result.clarify.clarification.options.map(({ id }) => id), [2, 3]);
});

for (const [i, [reference, expected]] of [
    ['con trai ấy', /mẹ của Đinh Văn Quyết là: Vũ Thị Thu/],
    ['con gái kia', /mẹ của Đinh Thị Linh là: Vũ Thị Thu/],
    ['đứa con gái đó', /mẹ của Đinh Thị Linh là: Vũ Thị Thu/],
    ['đứa con trai này', /mẹ của Đinh Văn Quyết là: Vũ Thị Thu/],
    ['cháu trai đó', /mẹ của Đinh Văn Quyết là: Vũ Thị Thu/],
    ['cháu gái ấy', /mẹ của Đinh Thị Linh là: Vũ Thị Thu/],
].entries()) {
    test(`“${reference}” giữ trọn cụm chỉ người con khi đổi sang hỏi mẹ`, async () => {
        assert.match(await askAboutChildren(`child-kin-${i}`, `Còn mẹ ${reference}?`), expected);
    });
}
