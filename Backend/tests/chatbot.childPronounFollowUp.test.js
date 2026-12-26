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
