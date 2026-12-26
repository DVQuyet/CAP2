const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e/ask');

const answerOf = async (question, session) => (await ask(question, session, 'wide')).body;

test('cách gọi trước tên riêng tìm đúng Yến và cha mẹ của Bách', async () => {
    const overview = await answerOf('Con Yến là ai?', 'young-title-overview');
    assert.equal(overview.intent, 'person_info');
    assert.match(overview.answer, /Phan Thị Yến/);
    const birth = await answerOf('Con Yến sinh năm nào?', 'young-title-birth');
    assert.match(birth.answer, /Phan Thị Yến.*1955/s);
    const parents = await answerOf('Thằng Bách là con ai?', 'young-title-parents');
    assert.equal(parents.intent, 'find_parents');
    assert.match(parents.answer, /Châu Thị Phượng/);
    assert.match(parents.answer, /Phan Văn Khải/);
});

test('các cách hỏi quan hệ con giữ nguyên ý định', async () => {
    const cases = [
        ['Con của Yến là ai?', 'relationship_expression'],
        ['Con ông Hòa là ai?', 'person_info'],
        ['Con tôi là ai?', 'find_by_kinship'],
        ['Con trai tôi là ai?', 'find_by_kinship'],
        ['Con dâu tôi là ai?', 'find_by_kinship'],
        ['Con út tôi là ai?', 'person_info'],
    ];
    for (const [index, [question, intent]] of cases.entries()) {
        assert.equal((await answerOf(question, `young-title-existing-${index}`)).intent, intent, question);
    }
});

test('hỏi lại khi Khải và con của Khải đều là cách hiểu có căn cứ', async () => {
    const result = await answerOf('Con Khải sinh năm nào?', 'young-title-two-readings');
    assert.equal(result.needsClarification, true);
    const names = result.candidates.map((candidate) => candidate.name);
    assert.ok(names.includes('Phan Văn Khải'));
    assert.ok(names.includes('Phan Văn Bách'));
});
