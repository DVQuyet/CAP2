// "<cách gọi> của <tên>" và "danh xưng + tên" ("chú Nam").
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { parseNamedRelationshipExpression } = require('../src/modules/chatbot/relationshipParsing');

test('"chú Nam" là danh xưng + tên; "chú út", "bà nội" vẫn là cách gọi', () => {
    assert.strictEqual(parseNamedRelationshipExpression('Anh trai của chú Nam là ai?').personName, 'Nam');
    assert.strictEqual(parseNamedRelationshipExpression('Anh trai của chú út là ai?'), null);
    assert.strictEqual(parseNamedRelationshipExpression('Con trai của bác Cả là ai?'), null);
    assert.strictEqual(parseNamedRelationshipExpression('Anh trai của bác ruột là ai?'), null);
});

test('người được gọi đứng trước "tôi gọi là gì"', () => {
    const fronted = parser.parse('Vợ của Khôi tôi gọi là gì?');
    assert.strictEqual(fronted.intent, 'find_relationship');
    assert.ok(fronted.entities.targetName.includes('Vợ của Khôi'));
    // "bố tôi" đi liền nhau: "tôi" thuộc cụm xưng hô, vẫn là câu hỏi cách gọi chung.
    assert.strictEqual(parser.parse('Vợ của anh trai bố tôi gọi là gì?').intent, 'kinship_call_term');
});
