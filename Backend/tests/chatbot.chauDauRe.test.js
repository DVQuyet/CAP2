// Cháu dâu, cháu rể và "vợ/chồng của cháu … tôi" (26/12 đêm): intents/inLawChain.js, intents/family.js, handlers/spouseOfKin.js.
// Hỏi qua đúng hàm POST /api/chatbot/ask trên họ Phan giả (scripts/chatbot-e2e/datasetWide.js, người hỏi id 50), không cần DB.
const test = require('node:test');
const assert = require('node:assert/strict');
const intentParser = require('../src/modules/chatbot/intentParserService');
const { ask } = require('../scripts/chatbot-e2e/ask');

const answerOf = async (question, session) => (await ask(question, session, 'wide')).body;

test('vợ của con và chồng của em lọc theo giới trước khi hỏi lại', async () => {
    const wife = await answerOf('Vợ của con tôi là ai?', 'spouse-of-child');
    assert.equal(wife.needsClarification, true);
    assert.deepEqual(wife.candidates.map(({ name }) => name).sort(), ['Phan Văn Bách', 'Phan Văn Thắng']);
    const husband = await answerOf('Chồng của em tôi là ai?', 'spouse-of-sibling');
    assert.match(husband.answer, /chồng của Phan Thị Yến là: Nhâm Văn Thịnh/);
    assert.ok(!husband.needsClarification);
});

test('liệt kê cháu dâu theo tên và đếm cháu dâu theo người hỏi', async () => {
    const { body } = await ask('Cháu dâu của ông Hòa là ai?', 'in-law-named', 'dinh');
    assert.match(body.answer, /cháu dâu của Đinh Văn Hòa gồm:.*Ngô Thị Hoa.*Bùi Thị Mai/s);
    const count = await answerOf('Tôi có mấy cháu dâu?', 'in-law-count');
    assert.match(count.answer, /bạn có 1 cháu dâu/);
});

test('parser: cháu dâu, cháu rể và vợ/chồng của cháu là find_spouse kèm ofKin', () => {
    const inLaw = intentParser.parse('Cháu dâu của tôi là ai?');
    assert.equal(inLaw.intent, 'find_spouse');
    assert.deepEqual(inLaw.entities.ofKin, { key: 'cháu', gender: 1, label: 'cháu dâu', list: true });
    assert.deepEqual(intentParser.parse('Cháu rể tôi tên gì?').entities.ofKin, { key: 'cháu', gender: 2, label: 'cháu rể', list: true });
    assert.equal(intentParser.parse('chau dau cua toi la ai').entities.ofKin.label, 'cháu dâu', 'không dấu: nhãn vẫn có dấu');
    assert.deepEqual(intentParser.parse('Chồng của cháu gái tôi là ai?').entities.ofKin, { key: 'cháu', gender: 2, label: 'cháu gái' });
    assert.deepEqual(intentParser.parse('Vợ của cháu trai tôi là ai?').entities.ofKin, { key: 'cháu', gender: 1, label: 'cháu trai' });
    assert.deepEqual(intentParser.parse('Vợ của cháu nội tôi là ai?').entities.ofKin, { key: 'cháu nội', gender: 1, label: 'cháu nội' });
    assert.deepEqual(intentParser.parse('Chồng của cháu nội tôi là ai?').entities.ofKin, { key: 'cháu nội', gender: 2, label: 'cháu nội' });
    assert.equal(intentParser.parse('vo cua chau ngoai toi la ai').entities.ofKin.key, 'cháu ngoại');
});

test('parser: câu cũ giữ nguyên', () => {
    assert.equal(intentParser.parse('Con dâu của tôi là ai?').intent, 'find_by_kinship');
    assert.equal(intentParser.parse('Vợ của Phan Văn Trí là ai?').entities.ofKin, undefined);
    assert.deepEqual(intentParser.parse('Vợ của con trai tôi là ai?').entities.targetName, ['con trai tôi']);
    assert.equal(intentParser.parse('Cháu trai của tôi là ai?').intent, 'named_descendants');
    assert.equal(intentParser.parse('Em dâu của bố tôi là ai?').intent, 'relationship_expression');
});

test('cháu dâu là vợ của cháu trai; chưa ghi cháu rể thì nói chưa tìm thấy', async () => {
    const wife = await answerOf('Cháu dâu của tôi là ai?', 'chau-1');
    assert.equal(wife.intent, 'find_spouse');
    assert.match(wife.answer, /cháu dâu của bạn là: Tiết Thị Quyên \(vợ của Phan Văn Phát\)/);
    assert.deepEqual(wife.personIds, [58]);
    const husband = await answerOf('Cháu rể của tôi là ai?', 'chau-2');
    assert.match(husband.answer, /chưa tìm thấy cháu rể của bạn/);
    assert.notEqual(husband.intent, 'unknown');
});

test('"vợ của cháu nội tôi": chỉ giữ cháu nam, còn một người thì trả lời thẳng', async () => {
    const wife = await answerOf('Vợ của cháu nội tôi là ai?', 'chau-3');
    assert.match(wife.answer, /vợ của Phan Văn Phát là: Tiết Thị Quyên/);
    assert.doesNotMatch(wife.answer, /Phan Thị Trúc|nội tôi/);
    assert.ok(!wife.needsClarification && !(wife.candidates || []).length);
    const husband = await answerOf('Chồng của cháu nội tôi là ai?', 'chau-4');
    assert.match(husband.answer, /chưa thấy dữ liệu chồng của Phan Thị Trúc/);
    assert.doesNotMatch(husband.answer, /Phan Văn Phát|nội tôi/);
});

test('"vợ của cháu trai tôi": nhiều cháu trai thì hỏi lại, không có cháu gái; chọn xong trả lời đúng người', async () => {
    const asked = await answerOf('Vợ của cháu trai tôi là ai?', 'chau-5');
    assert.equal(asked.needsClarification, true);
    assert.match(asked.answer, /khớp với "cháu trai của bạn"/);
    const names = asked.candidates.map((item) => item.name);
    assert.ok(names.includes('Phan Văn Phát') && names.includes('Ninh Văn Đạt') && names.includes('Phan Văn Dương'));
    assert.ok(!names.some((name) => /Thị/.test(name)), 'không có người nữ trong lựa chọn');
    const picked = await answerOf(String(names.indexOf('Phan Văn Phát') + 1), 'chau-5');
    assert.match(picked.answer, /vợ của Phan Văn Phát là: Tiết Thị Quyên/);

    const girls = await answerOf('Chồng của cháu gái tôi là ai?', 'chau-6');
    assert.deepEqual(girls.candidates.map((item) => item.name).sort(), ['Phan Thị Hiên', 'Phan Thị Trúc']);
    assert.doesNotMatch(girls.answer, /"gái tôi"/);
});
