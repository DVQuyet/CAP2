const test = require('node:test');
const assert = require('node:assert/strict');
const {
    parseLunarMonthDay, anniversaryInLunarYear, nextAnniversary,
} = require('../src/modules/calendar/lunarAnniversary');

test('dấu phân cách quyết định thứ tự ngay cả khi cả hai số đều có thể là tháng', () => {
    assert.deepEqual(parseLunarMonthDay(' 06-10 '), { month: 6, day: 10 });
    assert.deepEqual(parseLunarMonthDay('10/6'), { month: 6, day: 10 });
    assert.deepEqual(parseLunarMonthDay('10-06'), { month: 10, day: 6 });
    assert.deepEqual(parseLunarMonthDay('08-15'), parseLunarMonthDay('15/8'));
});

test('từ chối ngày tháng ngoài biên, thiếu phần và lẫn năm', () => {
    for (const value of [null, '', '12-00', '00-10', '13-01', '31/12', '15/', '2025-06-10', '15.8']) {
        assert.equal(parseLunarMonthDay(value), null, String(value));
    }
});

test('ngày lưu gốc vẫn là 30 sau khi tính giỗ tháng thiếu cho hai năm liên tiếp', () => {
    // Cặp ngày từ calendar.lunarAnniversary.test.js.
    const original = Object.freeze(parseLunarMonthDay('12-30'));
    const last = anniversaryInLunarYear(original, 2025);
    const next = nextAnniversary(original, '2026-02-17');
    assert.deepEqual([last.iso, last.day, last.shiftedFromDay], ['2026-02-16', 29, 30]);
    assert.deepEqual([next.iso, next.lunarYear, next.shiftedFromDay], ['2027-02-05', 2026, 30]);
    assert.equal(original.day, 30);
});
