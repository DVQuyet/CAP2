const test = require('node:test');
const assert = require('node:assert/strict');
const {
    parseHistoricalDate, sameExactDay, compareBirth, personBirth, personDeath,
    isDefinitelyAfter, ageRangeAt, formatDateForMessage,
} = require('../src/modules/genealogy/core/dates');

test('tháng Hai năm nhuận bao gồm ngày 29 nhưng không đồng nhất với một ngày chính xác', () => {
    const month = parseHistoricalDate('2024-02');
    const leap = parseHistoricalDate('2024-02-29');
    assert.equal(month.end - month.start + 1, 29);
    assert.equal(month.end, leap.start);
    assert.equal(compareBirth(month, leap), null);
    assert.equal(sameExactDay(month, parseHistoricalDate('2024-02-01')), false);
    assert.equal(sameExactDay(leap, parseHistoricalDate(new Date(2024, 1, 29))), true);
    assert.equal(formatDateForMessage(month), 'tháng 2/2024');
});

test('khoảng ngày chỉ kết thúc trước ngày tiếp theo khi vượt dung sai', () => {
    const first = parseHistoricalDate('2024-02');
    const next = parseHistoricalDate('2024-03-01');
    assert.equal(compareBirth(first, next), -1);
    assert.equal(compareBirth(next, first), 1);
    assert.equal(isDefinitelyAfter(next, first), true);
    assert.equal(isDefinitelyAfter(next, first, 1), false);
});

test('khoảng tuổi bao cả sai số hai đầu, thiếu ngày mất không thể tính tuổi khi mất', () => {
    const person = { birth_date: '1900-01-01', birth_date_precision: 'approximate', death_date: '1990' };
    const birth = personBirth(person);
    const death = personDeath(person);
    const range = ageRangeAt(birth, death);
    assert.ok(range.min < 85 && range.max > 95);
    assert.equal(formatDateForMessage(birth), 'khoảng năm 1900');
    assert.equal(formatDateForMessage(death), 'năm 1990');
    assert.equal(ageRangeAt(birth, personDeath({ ...person, death_date_precision: 'unknown' })), null);
});

// Cùng cặp ngày hợp lệ và không hợp lệ với validation.test.js.
test('không nhận 29/02 năm thường làm ngày chính xác', () => {
    assert.equal(parseHistoricalDate('2023-02-29'), null);
    assert.equal(sameExactDay(parseHistoricalDate('2023-02-29'), parseHistoricalDate('2023-03-01')), false);
});

test('chỉ biết tháng hoặc năm thì phần ngày thừa không làm mất thông tin', () => {
    assert.equal(parseHistoricalDate('2023-02-29', 'month').end, parseHistoricalDate('2023-02').end);
    assert.equal(parseHistoricalDate('2023-02-29', 'year').start, parseHistoricalDate('2023').start);
});
