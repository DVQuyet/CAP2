const test = require('node:test');
const assert = require('node:assert/strict');
const {
    convertLunar2SolarDate, solarIsoToLunar, formatLunarDisplay, toIsoDate,
} = require('../src/modules/calendar/lunarConversion');

// Các cặp ngày và tháng nhuận lấy từ calendar.lunarAnniversary.test.js.
test('đổi hai chiều qua giao năm âm và tháng sáu thường của năm có tháng nhuận', () => {
    for (const [iso, day, month, year] of [
        ['2026-02-16', 29, 12, 2025],
        ['2026-02-17', 1, 1, 2026],
        ['2025-07-04', 10, 6, 2025],
    ]) {
        assert.deepEqual(solarIsoToLunar(iso), { day, month, year, leap: 0 });
        assert.equal(convertLunar2SolarDate(day, month, year, 0), iso);
    }
});

test('tháng 6 nhuận tách biệt tháng thường, đổi ngược phải giữ cờ nhuận', () => {
    const leapIso = convertLunar2SolarDate(10, 6, 2025, 1);
    assert.ok(leapIso > '2025-07-04');
    const back = solarIsoToLunar(leapIso);
    assert.deepEqual(back, { day: 10, month: 6, year: 2025, leap: 1 });
    assert.equal(formatLunarDisplay(back), '10/06/2025 nhuận');
    assert.equal(convertLunar2SolarDate(1, 1, 2025, 1), null);
});

test('giờ có độ lệch lấy ngày Việt Nam, ngày dạng Việt Nam giữ nguyên ngày lịch', () => {
    assert.equal(toIsoDate('2026-02-16T16:59:59Z'), '2026-02-16');
    assert.equal(toIsoDate('2026-02-16T17:00:00Z'), '2026-02-17');
    assert.equal(formatLunarDisplay(solarIsoToLunar('17/02/2026')), '01/01/2026');
    assert.equal(solarIsoToLunar(''), null);
    assert.equal(formatLunarDisplay(null), '');
});

test('không chấp nhận cờ nhuận nếu đổi ngược chỉ thu được tháng thường', {
    todo: 'convertLunar2SolarDate bỏ qua cờ nhuận ngoài khoảng có tháng nhuận',
}, () => {
    assert.equal(convertLunar2SolarDate(1, 1, 2026, 1), null);
});
