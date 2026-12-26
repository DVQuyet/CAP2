const test = require('node:test');
const assert = require('node:assert/strict');
const { isoParts, isoFromParts, addDays, daysBetween, weekday, hasTimeZone } = require('../src/shared/utils/isoCalendar');

test('chuyển qua ngày nhuận theo cả hai chiều và đo khoảng cách có dấu', () => {
    assert.deepEqual(isoParts('2024-02-29'), { year: 2024, month: 2, day: 29 });
    assert.equal(addDays('2024-02-28', 1), '2024-02-29');
    assert.equal(addDays('2024-03-01', -1), '2024-02-29');
    assert.equal(daysBetween('2024-03-01', '2024-02-28'), -2);
    assert.equal(daysBetween('2023-02-28', '2023-03-01'), 1);
});

test('qua ranh giới năm vẫn tính đủ ngày và giữ cùng thứ sau một tuần', () => {
    assert.equal(isoFromParts(2026, 1, 0), '2025-12-31');
    const end = addDays('2025-12-31', 7);
    assert.equal(end, '2026-01-07');
    assert.equal(weekday(end), weekday('2025-12-31'));
    assert.equal(daysBetween(end, end), 0);
});

test('phân biệt giờ lịch địa phương với giờ có hậu tố múi giờ', () => {
    const local = '2026-02-16T17:00:00';
    assert.equal(hasTimeZone(local), false);
    assert.equal(hasTimeZone('2026-02-16'), false);
    for (const suffix of ['Z', '+07:00', '-0500', ' GMT', ' UTC']) {
        assert.equal(hasTimeZone(local + suffix), true, suffix);
    }
});
