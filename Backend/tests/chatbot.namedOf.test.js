// "A là gì của B" khi cả hai là họ tên (không có người hỏi): trước đây trả unknown ("ngoài phạm vi gia phả").
const test = require('node:test');
const assert = require('node:assert');
const intentParser = require('../src/modules/chatbot/intentParserService');

test('hai họ tên: so hai người, trả lời theo góc nhìn người đứng sau', () => {
    const parsed = intentParser.parse('Trần Văn Nam là gì của Phạm Văn Cường?');
    assert.strictEqual(parsed.intent, 'compare_relationship');
    assert.ok(parsed.entities.personAName.includes('Phạm Văn Cường'));
    assert.ok(parsed.entities.personBName.includes('Trần Văn Nam'));
    assert.strictEqual(intentParser.parse('tran van nam la gi cua pham van cuong').intent, 'compare_relationship', 'không dấu');
    assert.ok(intentParser.parse('Ông Hưng là gì của Trần Thị Út').entities.personBName.includes('Hưng'), 'bỏ danh xưng');
});

test('không lấy câu hỏi về chính người hỏi hoặc cách gọi chưa rõ', () => {
    assert.strictEqual(intentParser.parse('Trần Văn Nam là gì của tôi?').intent, 'find_relationship');
    assert.notStrictEqual(intentParser.parse('Chú út là gì của Trần Văn Hưng?').intent, 'compare_relationship');
    assert.strictEqual(intentParser.parse('ly thi mo la gi cua tran van nam').intent, 'compare_relationship', '"mo" trong tên không phải "mợ"');
});

test('một vế là cách gọi của người hỏi: giữ nguyên để tra theo đồ thị', () => {
    const own = intentParser.parse('Chú tôi là gì của Phạm Văn Cường?');
    assert.strictEqual(own.intent, 'compare_relationship');
    assert.deepStrictEqual(own.entities.personBName, ['Chú tôi']);
    assert.deepStrictEqual(intentParser.parse('Bà nội là gì của Trần Văn Nam?').entities.personBName, ['Bà nội tôi'], 'thêm "tôi"');
    assert.deepStrictEqual(intentParser.parse('Trần Văn Nam là gì của bố tôi?').entities.personAName, ['bố tôi']);
    assert.deepStrictEqual(intentParser.parse('ba noi la gi cua tran van nam').entities.personBName, ['ba noi toi'], 'không dấu một nghĩa');
    assert.notStrictEqual(intentParser.parse('ba toi la gi cua tran van nam').intent, 'compare_relationship', '"ba" không dấu hai nghĩa: để hỏi lại');
});

test('"A gọi B là gì" khi A không phải người hỏi: so hai người theo góc nhìn A', () => {
    const named = intentParser.parse('Đinh Văn Phúc gọi Đinh Văn Bình là gì?');
    assert.strictEqual(named.intent, 'compare_relationship');
    assert.deepStrictEqual(named.entities.personAName, ['Đinh Văn Phúc']);
    assert.deepStrictEqual(named.entities.personBName, ['Đinh Văn Bình']);
    assert.deepStrictEqual(intentParser.parse('Bố tôi gọi Đinh Văn Bình là gì?').entities.personAName, ['Bố tôi']);
    assert.strictEqual(intentParser.parse('Tôi nên gọi Đinh Văn Bình bằng gì?').intent, 'find_relationship', 'người gọi là "tôi": như cũ');
    assert.strictEqual(intentParser.parse('Gọi Đinh Văn Bình là gì?').intent, 'find_relationship');
});

test('"X là con của ai": hỏi cha mẹ của X', () => {
    const parents = intentParser.parse('Đinh Văn Nam là con của ai?');
    assert.strictEqual(parents.intent, 'find_parents');
    assert.strictEqual(parents.entities.parentType, 'both');
    assert.deepStrictEqual(parents.entities.targetName, ['Đinh Văn Nam']);
    assert.deepStrictEqual(intentParser.parse('Tôi là con của ai?').entities.targetName, ['tôi']);
    assert.strictEqual(intentParser.parse('dinh van nam la con cua ai').intent, 'find_parents', 'không dấu');
});

test('"Ai trong họ tên Linh?": tra người theo tên', () => {
    const found = intentParser.parse('Ai trong họ tên Linh?');
    assert.strictEqual(found.intent, 'person_exists');
    assert.ok(found.entities.targetName.includes('Linh'));
    assert.strictEqual(intentParser.parse('Những ai tên Hùng?').intent, 'person_exists');
    assert.notStrictEqual(intentParser.parse('Ai tên gì?').intent, 'person_exists', '"gì" không phải tên');
});

test('"X có vợ/chồng chưa", "lấy chồng chưa": hỏi vợ/chồng', () => {
    const asked = intentParser.parse('Cô tôi lấy chồng chưa?');
    assert.strictEqual(asked.intent, 'find_spouse');
    assert.strictEqual(asked.entities.spouseType, 'husband');
    assert.strictEqual(intentParser.parse('Đinh Văn Lâm có vợ chưa?').entities.spouseType, 'wife');
});

test('"con trai trưởng", "con gái út" của X', () => {
    const eldestSon = intentParser.parse('Con trai trưởng của ông Hòa là ai?');
    assert.strictEqual(eldestSon.intent, 'list_children');
    assert.strictEqual(eldestSon.entities.childFilter, 'son');
    assert.strictEqual(eldestSon.entities.order, 'first');
    assert.strictEqual(intentParser.parse('Con gái út của ông Hòa là ai?').entities.childFilter, 'daughter');
});

test('"A và B có phải anh em ruột/họ không": so hai người', () => {
    const parsed = intentParser.parse('Đinh Văn Lâm và Đinh Văn Phúc có phải anh em ruột không?');
    assert.strictEqual(parsed.intent, 'compare_relationship');
    assert.ok(parsed.entities.personBName.includes('Đinh Văn Phúc'));
});

test('"Vợ chú Nam là ai" (không có "của"), "Ông Hưng có mấy con dâu"', () => {
    const wife = intentParser.parse('Vợ chú Nam là ai?');
    assert.strictEqual(wife.intent, 'find_spouse');
    assert.ok(wife.entities.targetName.includes('Nam'));
    assert.strictEqual(intentParser.parse('Vợ tôi là ai?').intent, 'find_by_kinship', '"vợ tôi" giữ đường cũ');
    assert.notStrictEqual(intentParser.parse('Vợ chồng ông Hưng là ai?').intent, 'find_spouse', '"vợ chồng" là cặp, không phải vợ của "chồng ông Hưng"');
});
