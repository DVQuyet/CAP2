const test = require('node:test');
const assert = require('node:assert/strict');
const { parseVietnamDateTime } = require('../src/shared/utils/vietnamDateTime');

test('giờ nhập tại Việt Nam giữ nguyên đồng hồ và bổ sung giây', () => {
    assert.equal(parseVietnamDateTime(' 2026-12-26T00:05 '), '2026-12-26 00:05:00');
    assert.equal(parseVietnamDateTime('2026-12-26 23:59:59.987'), '2026-12-26 23:59:59');
});

test('biên 17 giờ UTC chuyển sang năm mới ở Việt Nam', () => {
    assert.equal(parseVietnamDateTime('2025-12-31T16:59:59Z'), '2025-12-31 23:59:59');
    assert.equal(parseVietnamDateTime('2025-12-31T17:00:00Z'), '2026-01-01 00:00:00');
});

test('hai cách ghi độ lệch múi giờ cùng trả một thời điểm', () => {
    for (const value of ['2024-03-01T01:00+0900', '2024-03-01T01:00+09:00', '2024-02-29T11:00-0500']) {
        assert.equal(parseVietnamDateTime(value), '2024-02-29 23:00:00');
    }
});

test('phân biệt bỏ giờ hẹn và nhập ngày giờ sai', () => {
    for (const value of [null, undefined, '   ']) assert.equal(parseVietnamDateTime(value), null);
    for (const value of ['2023-02-29T10:00', '2024-02-29', '2024-02-29T12:60', '2024-02-29T12:00+30:00']) {
        assert.equal(parseVietnamDateTime(value), undefined, value);
    }
});
