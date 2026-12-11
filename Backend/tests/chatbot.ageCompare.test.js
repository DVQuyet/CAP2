// So tuổi hai người, "là anh hay em của".
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeAgeGap } = require('../src/modules/chatbot/ageCompareHandler');

test('câu so tuổi và thứ bậc anh em', () => {
    assert.strictEqual(parser.parse('Tôi hơn Khôi mấy tuổi?').intent, 'age_compare');
    assert.strictEqual(parser.parse('Ai lớn hơn, bố tôi hay chú Nam?').intent, 'age_compare');
    assert.strictEqual(parser.parse('Chú Nam là anh hay em của bố tôi?').intent, 'compare_relationship');
    assert.strictEqual(parser.parse('Khôi là anh hay em của tôi?').intent, 'find_relationship');
    // Không có "tuổi": vẫn là so vai vế.
    assert.strictEqual(parser.parse('Tôi và Khôi ai lớn hơn?').intent, 'compare_relationship');
});

test('so theo năm sinh; thiếu ngày sinh thì nói rõ', () => {
    const a = { id: 1, display_name: 'A', birth_date: '1990-05-05' };
    const b = { id: 2, display_name: 'B', birth_date: new Date(1990, 0, 2) };
    assert.strictEqual(describeAgeGap(a, b), 'A và B cùng sinh năm 1990; B sinh trước.');
    assert.strictEqual(describeAgeGap({ ...a, birth_date_precision: 'year' }, b), 'A và B cùng sinh năm 1990.');
    assert.match(describeAgeGap(a, { ...b, birth_date: null }), /chưa ghi ngày sinh của B/);
    assert.match(describeAgeGap(a, { ...b, birth_date: '1980-01-01' }), /^B \(sinh 1980\) lớn tuổi hơn A \(sinh 1990\): hơn 10 tuổi/);
});
