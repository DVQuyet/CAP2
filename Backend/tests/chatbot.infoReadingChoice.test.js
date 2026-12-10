// "ba toi sinh nam nao": câu hỏi lại ở nhánh thông tin người có câu chờ (ambiguous_term), mỗi lựa chọn mang
// câu hỏi có dấu cùng trường thông tin. Cờ tắt: câu có dấu "bà tôi", "cố tôi" không bị parser cũ đọc thành cha, cô.
const test = require('node:test');
const assert = require('node:assert/strict');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const { infoQuestion, readingChoicePayload } = require('../src/modules/chatbot/infoReadingChoice');
const { resolveKinshipReference } = require('../src/modules/chatbot/kinshipReferenceService');

test('infoQuestion: câu có dấu theo trường thông tin', () => {
    assert.equal(infoQuestion('cha', 'birth_info'), 'Cha của tôi sinh năm nào?');
    assert.equal(infoQuestion('bà', 'hometown_info'), 'Bà của tôi quê ở đâu?');
    assert.equal(infoQuestion('bà', 'contact_info'), 'Số điện thoại của bà của tôi là gì?');
    assert.equal(infoQuestion('cha', null), 'Thông tin về cha của tôi');
});

test('readingChoicePayload: hỏi lại dạng cách gọi, có câu hỏi cho từng lựa chọn', () => {
    const expression = {
        clarification: { success: true, answer: 'Bạn muốn hỏi "cha" hay "bà"?', needsClarification: true, suggestions: [] },
        choices: [{ term: 'cha', names: ['Hùng'] }, { term: 'bà', names: ['Hoa', 'Sáu'] }],
    };
    const payload = readingChoicePayload(expression, { intent: 'person_info', subtype: 'birth_info' });
    assert.equal(payload.intent, 'person_info');
    assert.equal(payload.clarification.kind, 'ambiguous_term');
    assert.deepEqual(payload.clarification.options.map((option) => option.label), ['Cha', 'Bà']);
    assert.equal(payload.clarification.options[1].hint, 'Hoa, Sáu');
    assert.deepEqual(payload.suggestions.map((item) => item.text), ['Cha của tôi sinh năm nào?', 'Bà của tôi sinh năm nào?']);
    assert.deepEqual(payload.clarificationTerms, ['cha', 'bà']);
    assert.equal(payload.clarificationTermsKey, 'ambiguous_term:bà|cha');
});

test('readingChoicePayload: thiếu choices thì giữ câu hỏi lại cũ', () => {
    const payload = readingChoicePayload({ clarification: { answer: 'x', needsClarification: true } }, { intent: 'person_info' });
    assert.equal(payload.answer, 'x');
    assert.equal(payload.clarification, undefined);
});

function stubChain(t, byKeys) {
    const people = new Map();
    for (const list of Object.values(byKeys)) list.forEach((person) => people.set(person.id, person));
    t.mock.method(relationshipEngine, 'resolveKinshipChain', async (_id, keys) => {
        const found = byKeys[keys.join('>')] || [];
        return { ok: found.length > 0, last: found.map((person) => ({ id: person.id, name: person.display_name, label: keys.at(-1), person })) };
    });
    t.mock.method(relationshipEngine, 'loadClanGraph', async () => ({ people }));
}

for (const [name, key, expected] of [['bà tôi', 'bà', [3, 4]], ['cố tôi', 'cụ', [9]]]) {
    test(`cờ tắt: "${name}" đọc theo bảng từ xưng hô (${key})`, async (t) => {
        const previous = process.env.CHATBOT_ACCENT_FIRST;
        process.env.CHATBOT_ACCENT_FIRST = '0';
        t.after(() => { process.env.CHATBOT_ACCENT_FIRST = previous ?? ''; });
        stubChain(t, {
            cha: [{ id: 2, display_name: 'Cha' }],
            'bà': [{ id: 3, display_name: 'Bà nội' }, { id: 4, display_name: 'Bà ngoại' }],
            'cụ': [{ id: 9, display_name: 'Cụ' }],
        });
        const result = await resolveKinshipReference({ clanId: 1, currentMemberId: 1, names: [name] });
        const ids = result.status === 'resolved' ? [result.person.id] : result.candidates.map((person) => person.id);
        assert.deepEqual(ids, expected);
    });
}

test('lựa chọn đã nhớ trong hội thoại: không hỏi lại "ba toi"', async (t) => {
    stubChain(t, { cha: [{ id: 2, display_name: 'Cha' }], 'bà': [{ id: 3, display_name: 'Bà' }] });
    const result = await resolveKinshipReference({ clanId: 1, currentMemberId: 1, names: ['ba toi'], chosenTerm: () => 'cha' });
    assert.equal(result.expression.clarification, undefined);
    assert.equal(result.person?.id ?? result.candidates?.[0]?.id, 2);
});
