// Câu về một người hoặc một cái tên không được biến thành câu đếm cả dòng họ, và "trong họ" không dính vào tên.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');

test('"trong họ" không thuộc tên người cần tra', () => {
    for (const question of ['Có ai tên Hùng trong họ không?', 'Trong họ có ai tên Hùng không?', 'Ai tên Hùng trong dòng họ?']) {
        const parsed = parser.parse(question);
        assert.strictEqual(parsed.intent, 'person_exists', question);
        assert.deepStrictEqual(parsed.entities.targetName, ['Hùng'], question);
    }
});

test('hỏi đời của một người', () => {
    assert.strictEqual(parser.parse('Tôi cách cụ tổ mấy đời?').intent, 'find_generation');
    assert.strictEqual(parser.parse('Tôi cách cụ tổ mấy đời?').entities.source, 'current_member');
    assert.strictEqual(parser.parse('Đời của tôi có bao nhiêu người?').intent, 'same_generation');
    assert.deepStrictEqual(parser.parse('Cùng đời với chú Nam có mấy người?').entities.targetName, ['chú Nam', 'Nam']);
});

test('câu đếm của gia phả giữ nguyên', () => {
    for (const question of ['Gia phả có mấy đời?', 'Đời thứ 3 có bao nhiêu người?', 'Đời của dòng họ có mấy người?']) {
        assert.strictEqual(parser.parse(question).intent, 'stats_count', question);
    }
});
