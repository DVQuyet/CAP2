const test = require('node:test');
const assert = require('node:assert/strict');
const { countLines, compare } = require('../scripts/check-file-size');

test('countLines: không tính dòng rỗng cuối do xuống dòng, hiểu CRLF', () => {
    assert.equal(countLines(''), 0);
    assert.equal(countLines('a\nb\n'), 2);
    assert.equal(countLines('a\r\nb'), 2);
});

test('compare: file mới vượt hoặc file cũ tăng là lỗi; giảm được ghi nhận', () => {
    const { errors, lowered } = compare({ 'a.js': 500, 'b.js': 410, 'c.js': 450 }, { 'a.js': 500, 'b.js': 405, 'd.js': 900 });
    assert.equal(errors.length, 2);
    assert.deepEqual(lowered, { 'd.js': 0 });
});
