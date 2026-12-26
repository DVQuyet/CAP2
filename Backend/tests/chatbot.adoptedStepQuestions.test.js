// Con nuôi, con riêng của người hỏi và cha mẹ nuôi (26/12 đêm): intents/family.js, handlers/adoptiveParents.js.
// Hỏi qua đúng hàm POST /api/chatbot/ask trên dữ liệu giả (họ Đinh: Đinh Văn Phúc là con nuôi của Đinh Văn Bình và
// Hoàng Thị Nga; họ Phan: Phan Văn Phước là con nuôi của Phan Văn Vinh, Mạc Thị Vy ghi con riêng trong nhà người hỏi).
const test = require('node:test');
const assert = require('node:assert/strict');
const intentParser = require('../src/modules/chatbot/intentParserService');
const { ask } = require('../scripts/chatbot-e2e/ask');

const answerOf = async (question, session, dataset = 'dinh') => (await ask(question, session, dataset)).body;

test('parser: con nuôi, con riêng của tôi là danh sách con; cha mẹ nuôi là find_parents kèm adoptive', () => {
    assert.deepEqual(intentParser.parse('Con nuôi của tôi là ai?').entities, { targetName: ['tôi'], childFilter: 'adopted' });
    assert.deepEqual(intentParser.parse('Con riêng của tôi là ai?').entities, { targetName: ['tôi'], childFilter: 'step' });
    assert.equal(intentParser.parse('con nuoi cua toi la ai').intent, 'list_children');
    const father = intentParser.parse('Cha nuôi của tôi là ai?');
    assert.equal(father.intent, 'find_parents');
    assert.deepEqual(father.entities, { parentType: 'father', adoptive: true, targetName: ['tôi'] });
    assert.equal(intentParser.parse('Mẹ nuôi của Đinh Văn Phúc tên gì?').entities.parentType, 'mother');
    assert.equal(intentParser.parse('Bố mẹ nuôi của Đinh Văn Phúc là ai?').entities.parentType, 'both');
    assert.equal(intentParser.parse('Ai là bố nuôi của Đinh Văn Phúc?').entities.adoptive, true);
});

test('parser: câu "Cha của X là ai" và "con riêng của vợ tôi" giữ nguyên', () => {
    assert.equal(intentParser.parse('Cha của Đinh Văn Phúc là ai?').entities.adoptive, undefined);
    assert.equal(intentParser.parse('Bố tôi là ai?').entities.adoptive, undefined);
    assert.equal(intentParser.parse('Con riêng của vợ tôi là ai?').entities.childFilter, 'spouse_step');
    assert.equal(intentParser.parse('Con nuôi của Đinh Văn Bình là ai?').entities.childFilter, 'adopted');
});

test('con nuôi, con riêng của người hỏi', async () => {
    const none = await answerOf('Con nuôi của tôi là ai?', 'nuoi-1');
    assert.equal(none.intent, 'list_children');
    assert.match(none.answer, /chưa thấy dữ liệu con nuôi của Đinh Văn Quyết/);
    assert.match((await answerOf('Con riêng của tôi là ai?', 'nuoi-2')).answer, /chưa thấy dữ liệu con riêng của Đinh Văn Quyết/);
    assert.match((await answerOf('Con nuôi của Đinh Văn Bình là ai?', 'nuoi-3')).answer, /con nuôi của Đinh Văn Bình là: Đinh Văn Phúc/);
    const step = await answerOf('Con riêng của tôi là ai?', 'nuoi-4', 'wide');
    assert.match(step.answer, /con riêng của Phan Văn Khải là: Mạc Thị Vy/);
    assert.deepEqual(step.people.map((person) => person.id), [37]);
});

test('cha mẹ nuôi: trả người có ghi nuôi, không có thì nói chưa ghi', async () => {
    assert.match((await answerOf('Cha nuôi của Đinh Văn Phúc là ai?', 'nuoi-5')).answer, /cha nuôi của Đinh Văn Phúc là: Đinh Văn Bình/);
    assert.match((await answerOf('Mẹ nuôi của Đinh Văn Phúc là ai?', 'nuoi-6')).answer, /mẹ nuôi của Đinh Văn Phúc là: Hoàng Thị Nga/);
    assert.match((await answerOf('cha nuoi cua Dinh Van Phuc la ai', 'nuoi-7')).answer, /Đinh Văn Bình/);
    const mine = await answerOf('Cha nuôi của tôi là ai?', 'nuoi-8');
    assert.equal(mine.intent, 'find_parents');
    assert.match(mine.answer, /Gia phả chưa ghi cha nuôi của bạn/);
    assert.match((await answerOf('Cha nuôi của Đinh Văn Bình là ai?', 'nuoi-9')).answer, /chưa ghi cha nuôi của Đinh Văn Bình/);
    assert.match((await answerOf('Bố nuôi của Phan Văn Phước là ai?', 'nuoi-10', 'wide')).answer, /cha nuôi của Phan Văn Phước là: Phan Văn Vinh/);
});

test('"Cha của X là ai" không đổi: con nuôi vẫn chưa có thông tin cha', async () => {
    assert.match((await answerOf('Cha của Đinh Văn Phúc là ai?', 'nuoi-11')).answer, /chưa có thông tin cha của Đinh Văn Phúc/);
});
