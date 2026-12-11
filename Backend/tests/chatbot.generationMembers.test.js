// "Đời thứ N có những ai?": parser intents/generationMembers.js và câu trả lời generationMembersHandler.describeGeneration.
const test = require('node:test');
const assert = require('node:assert/strict');
const intentParser = require('../src/modules/chatbot/intentParserService');
const { describeGeneration } = require('../src/modules/chatbot/generationMembersHandler');

test('parser: liệt kê một đời; câu đếm và câu "tôi đời thứ mấy" giữ như cũ', () => {
    for (const question of ['Đời thứ 4 có những ai?', 'Những ai thuộc đời thứ 4?', 'Liệt kê đời thứ 4', 'doi thu 4 co nhung ai']) {
        const parsed = intentParser.parse(question);
        assert.equal(parsed.intent, 'generation_members', question);
        assert.equal(parsed.entities.generation, 4, question);
    }
    assert.equal(intentParser.parse('Đời thứ 4 có bao nhiêu người?').intent, 'stats_count');
    assert.equal(intentParser.parse('Tôi thuộc đời thứ mấy?').intent, 'find_generation');
});

test('câu trả lời: theo năm sinh, chưa có ai thì nói rõ', () => {
    const people = [
        { id: 2, display_name: 'Đinh Thị Linh', birth_date: '1998-04-04' },
        { id: 1, display_name: 'Đinh Văn Quyết', birth_date: '1995-03-08' },
        { id: 3, display_name: 'Bùi Thị Mai', birth_date: null },
    ];
    assert.equal(describeGeneration(4, people), 'Theo dữ liệu gia phả hiện tại, đời thứ 4 có 3 người: Đinh Văn Quyết (1995), Đinh Thị Linh (1998), Bùi Thị Mai.');
    assert.match(describeGeneration(9, []), /chưa có ai được ghi ở đời thứ 9/);
});
