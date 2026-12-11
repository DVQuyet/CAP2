// "con trai đầu", "con gái lớn", "trưởng nữ của X": hỏi con theo thứ bậc (trước đây không hiểu).
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');

const entities = (question) => {
    const parsed = parser.parse(question);
    assert.strictEqual(parsed.intent, 'list_children', question);
    return parsed.entities;
};

test('thứ bậc kèm giới tính', () => {
    for (const [question, order, childFilter] of [
        ['Con trai đầu của ông Hòa là ai?', 'first', 'son'],
        ['Con gái lớn của ông Hòa là ai?', 'first', 'daughter'],
        ['Trưởng nữ của ông Hòa là ai?', 'first', 'daughter'],
        ['Trưởng nam của ông Hòa', 'first', 'son'],
        ['Út nữ của ông Hòa là ai?', 'last', 'daughter'],
        ['Con trai nhỏ nhất của ông Hòa là ai?', 'last', 'son'],
        ['Con lớn nhất của ông Hòa là ai?', 'first', undefined],
    ]) {
        const found = entities(question);
        assert.strictEqual(found.order, order, question);
        assert.strictEqual(found.childFilter, childFilter, question);
        assert.deepStrictEqual(found.targetName, ['ông Hòa', 'Hòa'], question);
    }
});
