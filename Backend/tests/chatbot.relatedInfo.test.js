// "<cách gọi> của <họ tên> + trường thông tin": parser intents/relatedInfo.js (dùng ở cả hai chế độ cờ).
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRelatedPersonInfo } = require('../src/modules/chatbot/intents/relatedInfo');

test('người thân của người khác: tách người chủ và chuỗi xưng hô', () => {
    const wife = parseRelatedPersonInfo('Vợ của Đinh Văn Lâm sinh năm nào?');
    assert.equal(wife.intent, 'person_info');
    assert.equal(wife.subtype, 'birth_info');
    assert.equal(wife.entities[0], 'Đinh Văn Lâm');
    assert.deepEqual(wife.relationOf, { keys: ['vợ'], label: 'vợ' });

    const plain = parseRelatedPersonInfo('vo cua dinh van lam sinh nam nao');
    assert.deepEqual(plain.relationOf.keys, ['vợ'], 'không dấu vẫn nhận "vợ"');
    assert.equal(plain.entities[0], 'dinh van lam');

    const chain = parseRelatedPersonInfo('Con trai của vợ của Đinh Văn Lâm quê ở đâu?');
    assert.deepEqual(chain.relationOf.keys, ['vợ', 'con trai'], 'đi từ người chủ ra');
    assert.equal(chain.subtype, 'hometown_info');

    assert.deepEqual(parseRelatedPersonInfo('Vợ Đinh Văn Lâm quê ở đâu?').relationOf.keys, ['vợ'], '"vợ" không phải danh xưng');
});

test('chuỗi xưng hô của người hỏi: để resolveKinshipReference xử lý', () => {
    const result = parseRelatedPersonInfo('Vợ của ông nội tôi sinh năm nào?');
    assert.equal(result.relationOf, undefined);
    assert.deepEqual(result.entities, ['Vợ của ông nội tôi']);
    assert.equal(parseRelatedPersonInfo('Bố tôi sinh năm nào?'), null, 'parser thông tin người đã hiểu');
    assert.equal(parseRelatedPersonInfo('Bố của tôi sinh năm nào?'), null);
});

test('không bắt nhầm', () => {
    assert.equal(parseRelatedPersonInfo('Bà Nguyễn Thị Hoa sinh năm nào?'), null, '"Bà" trước họ tên là danh xưng');
    assert.equal(parseRelatedPersonInfo('Ông Đinh Văn Bình sinh năm nào?'), null);
    assert.equal(parseRelatedPersonInfo('Vợ của Đinh Văn Lâm là ai?'), null, 'không hỏi trường thông tin');
    assert.equal(parseRelatedPersonInfo('Chồng của bà ấy sinh năm nào?'), null, 'đại từ do bước thay đại từ lo');
    assert.equal(parseRelatedPersonInfo('nhánh của ông bình sinh năm 1940 có bao nhiêu người'), null, 'câu đếm');
    assert.equal(parseRelatedPersonInfo('Đinh Văn Lâm sinh năm nào?'), null);
});

test('người chủ là danh xưng + tên một chữ: "vợ của bác Bình"', () => {
    const wife = parseRelatedPersonInfo('Vợ của bác Bình sinh năm nào?');
    assert.equal(wife.intent, 'person_info');
    assert.deepEqual(wife.relationOf.keys, ['vợ']);
    assert.ok(wife.entities.includes('Bình'), JSON.stringify(wife.entities));
    assert.deepEqual(parseRelatedPersonInfo('Con trai của chú Lâm quê ở đâu?').relationOf.keys, ['con trai']);
    assert.deepEqual(parseRelatedPersonInfo('vo cua ong binh sinh nam nao').relationOf.keys, ['vợ'], 'không dấu');
    assert.equal(parseRelatedPersonInfo('Vợ của ông ấy sinh năm nào?'), null, 'đại từ: để bước thay đại từ lo');
    assert.equal(parseRelatedPersonInfo('Bác Bình sinh năm nào?'), null, 'không có cách gọi đứng trước danh xưng');
});
