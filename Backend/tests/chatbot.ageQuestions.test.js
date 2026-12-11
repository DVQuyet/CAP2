// Câu hỏi tuổi, sinh nhật của một người: tên "Nam" không bị đọc là giới tính, cụm hỏi tuổi không dính vào tên.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');

const info = (question, subtype, name) => {
    const parsed = parser.parse(question);
    assert.strictEqual(parsed.intent, 'person_info', question);
    assert.strictEqual(parsed.subtype, subtype, question);
    assert.strictEqual(parsed.entities[0], name, question);
};

test('hỏi tuổi người tên Nam đi nhánh thông tin người, không đếm giới tính', () => {
    info('Trần Văn Nam bao nhiêu tuổi?', 'age_info', 'Trần Văn Nam');
    info('Chú Nam năm nay mấy tuổi?', 'age_info', 'Chú Nam');
    info('Ông nội mất lúc mấy tuổi?', 'age_info', 'Ông nội');
});

test('sinh nhật, sinh tháng mấy là hỏi ngày sinh của một người', () => {
    info('Sinh nhật chú Nam là ngày nào?', 'birth_info', 'chú Nam');
    info('Chú Nam sinh tháng mấy?', 'birth_info', 'Chú Nam');
});

test('câu đếm vẫn là thống kê', () => {
    assert.strictEqual(parser.parse('Có bao nhiêu nam trong họ?').intent, 'stats_count');
    assert.strictEqual(parser.parse('Gia phả có bao nhiêu người?').intent, 'stats_count');
});
