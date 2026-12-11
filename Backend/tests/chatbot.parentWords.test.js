// "Tên vợ chú Nam", "Ai sinh ra bố tôi?": cách hỏi vợ/chồng, cha mẹ trước đây không hiểu.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');

const check = (question, intent, targetName) => {
    const parsed = parser.parse(question);
    assert.strictEqual(parsed.intent, intent, question);
    assert.deepStrictEqual(parsed.entities.targetName, targetName, question);
};

test('hỏi bằng "tên ..."', () => {
    check('Tên vợ chú Nam', 'find_spouse', ['chú Nam', 'Nam']);
    check('Tên của vợ chú Nam là gì?', 'find_spouse', ['chú Nam', 'Nam']);
    check('Tên bố của chú Nam là gì?', 'find_parents', ['chú Nam', 'Nam']);
    check('Cho tôi biết tên mẹ chú Nam', 'find_parents', ['chú Nam', 'Nam']);
});

test('hỏi bằng "ai sinh ra ..."', () => {
    check('Ai sinh ra bố tôi?', 'find_parents', ['bố tôi']);
    check('Ai sinh ra chú Nam?', 'find_parents', ['chú Nam', 'Nam']);
});
