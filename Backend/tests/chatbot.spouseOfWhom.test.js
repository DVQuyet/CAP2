// "X là vợ/chồng của ai", "vợ chồng X".
const test = require('node:test');
const assert = require('node:assert');
const { parseSpouse } = require('../src/modules/chatbot/intents/family');
const { makeNameAlternatives } = require('../src/modules/chatbot/intents/shared');

test('hỏi người bên kia của hôn nhân', () => {
    assert.strictEqual(parseSpouse('Lý Thị Mơ là vợ ai?').entities.spouseType, 'husband');
    assert.strictEqual(parseSpouse('Trần Văn Nam là chồng của ai?').entities.spouseType, 'wife');
    assert.strictEqual(parseSpouse('Tôi là chồng của ai?'), null);
});

test('"vợ chồng X" tra theo người được gọi tên; "vợ chồng tôi" giữ nguyên', () => {
    assert.ok(makeNameAlternatives('Vợ chồng chú Nam').includes('Nam'));
    assert.deepStrictEqual(makeNameAlternatives('vợ chồng tôi'), ['vợ chồng tôi']);
});
