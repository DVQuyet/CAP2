const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { buildYearlyPersonEvents, convertLunar2SolarDate, solarIsoToLunar } = require('../src/modules/calendar/calendar.controller');

test('yêu cầu tháng nhuận không tồn tại không được trả tháng thường', () => {
    const regular = convertLunar2SolarDate(1, 1, 2026, 0);
    assert.equal(solarIsoToLunar(regular).leap, 0);
    assert.equal(convertLunar2SolarDate(1, 1, 2026, 1), null);
});

test('hồ sơ mất tháng 6 nhuận năm 2025 vẫn giỗ tháng 6 thường năm sau', async () => {
    const death = convertLunar2SolarDate(10, 6, 2025, 1);
    assert.deepEqual(solarIsoToLunar(death), { day: 10, month: 6, year: 2025, leap: 1 });
    const person = { id: 2, is_living: 0, death_date: death, death_date_precision: 'exact' };
    createMockDb((sql) => /FROM people WHERE clan_id/.test(sql) ? [[person]] : [[]]);
    const events = await buildYearlyPersonEvents({ clanId: 4, from: '2026-01-01', to: '2026-12-31' });
    assert.deepEqual(events.map((event) => event.date), [convertLunar2SolarDate(10, 6, 2026, 0)]);
    assert.match(events[0].note, /Mất vào tháng nhuận nên giỗ tính theo tháng thường/);
    assert.equal(convertLunar2SolarDate(10, 6, 2026, 1), null);
});
