// "ba toi sinh nam nao" (không dấu): nhánh thông tin người hỏi lại cha/bà khi hai cách đọc ra người khác nhau,
// ở cả cờ CHATBOT_ACCENT_FIRST tắt (parser cũ) và bật.
const test = require('node:test');
const assert = require('node:assert/strict');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const { resolveKinshipReference } = require('../src/modules/chatbot/kinshipReferenceService');

const FATHER = { id: 2, display_name: 'Cha' };
const GRANDMA = { id: 3, display_name: 'Bà' };

function stubEngine(t, byKeys) {
    t.mock.method(relationshipEngine, 'resolveKinshipChain', async (_id, keys) => {
        const people = byKeys[keys.join('>')] || [];
        return { ok: people.length > 0, last: people.map((person) => ({ id: person.id, name: person.display_name, person })) };
    });
    t.mock.method(relationshipEngine, 'loadClanGraph', async () => ({ people: new Map([[2, FATHER], [3, GRANDMA]]) }));
}

for (const flag of ['0', '1']) {
    test(`"ba toi" ở nhánh thông tin người: hỏi lại khi cha và bà đều có người (cờ ${flag || 'tắt'})`, async (t) => {
        const previous = process.env.CHATBOT_ACCENT_FIRST;
        process.env.CHATBOT_ACCENT_FIRST = flag;
        t.after(() => { process.env.CHATBOT_ACCENT_FIRST = previous ?? ''; });
        stubEngine(t, { cha: [FATHER], 'bà': [GRANDMA] });
        const result = await resolveKinshipReference({ clanId: 1, currentMemberId: 1, names: ['ba toi'] });
        assert.equal(result.status, 'ambiguous');
        assert.match(result.expression.clarification.answer, /Bạn muốn hỏi "cha" \(Cha\) hay "bà" \(Bà\)/);
    });
}

test('"ba toi" chỉ một cách đọc có người (cờ tắt): không hỏi lại', async (t) => {
    const previous = process.env.CHATBOT_ACCENT_FIRST;
    process.env.CHATBOT_ACCENT_FIRST = '0';
    t.after(() => { process.env.CHATBOT_ACCENT_FIRST = previous ?? ''; });
    stubEngine(t, { cha: [FATHER] });
    const result = await resolveKinshipReference({ clanId: 1, currentMemberId: 1, names: ['ba toi'] });
    assert.equal(result?.expression?.clarification, undefined);
});
