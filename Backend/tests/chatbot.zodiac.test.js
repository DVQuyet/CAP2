// "X tuổi con gì?": tuổi âm tính theo năm âm lịch, không lấy thẳng năm dương.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeZodiac, canChiOf } = require('../src/modules/chatbot/zodiacHandler');

test('nhận câu hỏi tuổi con giáp, có dấu và không dấu', () => {
    for (const question of ['Chú Nam tuổi con gì?', 'chu Nam tuoi con gi', 'Bố tôi cầm tinh con gì', 'Ông Hưng tuổi gì?', 'Chú Nam sinh năm con gì']) {
        assert.strictEqual(parser.parse(question).intent, 'zodiac', question);
    }
    assert.strictEqual(parser.parse('Tôi tuổi con gì?').entities.person.self, true);
});

test('câu hỏi số tuổi hoặc không nói về một người thì không phải con giáp', () => {
    for (const question of ['Chú Nam bao nhiêu tuổi?', 'Trong họ ai tuổi Thìn?', 'Năm nay là tuổi con gì', 'Cưới năm nay hợp tuổi gì']) {
        assert.notStrictEqual(parser.parse(question).intent, 'zodiac', question);
    }
});

test('can chi đúng mốc đã biết', () => {
    assert.strictEqual(canChiOf(1984), 'Giáp Tý (con chuột)');
    assert.strictEqual(canChiOf(2026), 'Bính Ngọ (con ngựa)');
});

test('ngày đủ: đổi sang âm lịch, sinh trước Tết thuộc năm trước', () => {
    const person = (birth_date, birth_date_precision = 'exact') => ({ display_name: 'Nguyễn Văn Nam', birth_date, birth_date_precision });
    assert.match(describeZodiac(person('1987-03-05')), /05\/03\/1987, tuổi Đinh Mão \(con mèo\)/);
    assert.match(describeZodiac(person('1987-01-10')), /năm âm lịch 1986\), tuổi Bính Dần \(con hổ\)/);
    // Tết Đinh Mão là 29/01/1987.
    assert.match(describeZodiac(person('1987-01-28')), /Bính Dần/);
    assert.match(describeZodiac(person('1987-01-29')), /Đinh Mão/);
});

test('chỉ ghi năm thì nói rõ cả khả năng sinh trước Tết; thiếu ngày thì không đoán', () => {
    const yearOnly = describeZodiac({ display_name: 'Nam', birth_date: '1987-01-01', birth_date_precision: 'year' });
    assert.match(yearOnly, /sinh năm 1987: tuổi Đinh Mão.*trước Tết.*Bính Dần/);
    assert.match(describeZodiac({ display_name: 'Nam', birth_date: null }), /chưa ghi ngày sinh/);
    assert.match(describeZodiac({ display_name: 'Nam', birth_date: '1987-03-05', birth_date_precision: 'unknown' }), /chưa ghi ngày sinh/);
});
