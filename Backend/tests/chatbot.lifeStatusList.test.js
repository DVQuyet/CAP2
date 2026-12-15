// Danh sách theo đời và theo còn sống / đã mất; đời của một người hỏi nhiều cách.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeGeneration } = require('../src/modules/chatbot/generationMembersHandler');

test('đời viết bằng chữ, lọc còn sống / đã mất', () => {
    const expected = [
        ['Ai đời thứ nhất?', { generation: 1 }],
        ['Đời đầu tiên có những ai?', { generation: 1 }],
        ['Đời thứ hai gồm những ai?', { generation: 2 }],
        ['Ai còn sống ở đời thứ 2?', { generation: 2, status: 'living' }],
        ['Đời thứ 3 còn ai sống?', { generation: 3, status: 'living' }],
        ['Những ai đã mất?', { generation: null, status: 'deceased' }],
        ['Trong họ ai còn sống?', { generation: null, status: 'living' }],
    ];
    for (const [question, entities] of expected) {
        const parsed = parser.parse(question);
        assert.strictEqual(parsed.intent, 'generation_members', question);
        assert.deepStrictEqual(parsed.entities, entities, question);
    }
    for (const question of ['Chú Nam còn sống không?', 'Trong họ có bao nhiêu người đã mất?']) {
        assert.notStrictEqual(parser.parse(question).intent, 'generation_members', question);
    }
});

test('đời của một người', () => {
    for (const question of ['Đời tôi là đời thứ mấy?', 'Đời của mình là đời mấy?']) {
        assert.strictEqual(parser.parse(question).entities.source, 'current_member', question);
    }
    assert.ok(parser.parse('Đời chú Nam là đời thứ mấy?').entities.targetName.includes('Nam'));
});

test('câu trả lời ghi rõ phạm vi', () => {
    const people = [{ id: 1, display_name: 'A', birth_date: '1900-01-01' }];
    assert.match(describeGeneration(null, people, 'deceased'), /gia phả có 1 người đã mất: A \(1900\)/);
    assert.match(describeGeneration(2, [], 'living'), /đời thứ 2 chưa ghi ai còn sống/);
});
