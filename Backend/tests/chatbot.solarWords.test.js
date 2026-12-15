// "Ngày dương / lịch âm" trong câu hỏi giỗ không bị sửa thành "dượng", không dính vào tên người.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { normalizeTyping } = require('../src/modules/chatbot/typingNormalizer');

test('"dương" giữ nguyên khi chuẩn hóa câu gõ', () => {
    for (const question of ['Giỗ cụ Thành ngày dương là ngày nào?', 'Đinh Thị Dương là ai?']) {
        assert.ok(normalizeTyping(question).includes(question.includes('Thị') ? 'Dương' : 'dương'), question);
    }
});

test('đuôi lịch dương/âm không thuộc tên người; "ông Dương" vẫn là tên', () => {
    for (const question of ['Giỗ cụ Thành ngày dương năm nay là ngày nào?', 'Giỗ cụ Thành theo lịch dương là ngày nào?', 'Giỗ cụ Thành âm lịch là ngày nào?']) {
        const { intent, entities } = parser.parse(question);
        assert.strictEqual(intent, 'person_anniversary', question);
        assert.ok(entities.targetName.includes('Thành'), question);
        assert.ok(!entities.targetName.some((name) => /dương|lịch/i.test(name)), question);
    }
    assert.ok(parser.parse('Giỗ ông Dương là ngày nào?').entities.targetName.includes('Dương'));
});
