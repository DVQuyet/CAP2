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
