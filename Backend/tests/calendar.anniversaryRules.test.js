// Ngày giỗ, sinh nhật tự tính: không có trước khi mất/sinh; năm dương có hai ngày giỗ âm; khớp với lịch người dùng tự ghi.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');

const dead = (extra) => ({ id: 3, display_name: 'Đinh Văn Hòa', is_living: 0, death_date: null, death_date_precision: 'exact', death_anniversary_lunar: null, ...extra });
const datesOf = async (person, from, to) => {
    createMockDb((sql) => (/FROM people WHERE clan_id = \?/.test(sql) ? [[person]] : [[]]));
    return (await calendar.buildYearlyPersonEvents({ clanId: 1, from, to })).map((event) => event.event_date);
};

test('không có ngày giỗ trước hoặc đúng ngày mất', async () => {
    const dates = await datesOf(dead({ death_date: '2025-06-10' }), '2023-01-01', '2027-12-31');
    assert.deepEqual(dates, ['2026-06-29', '2027-06-19'], 'giỗ đầu là lần đầu tiên');
    const recorded = await datesOf(dead({ death_date: '2025-01-01', death_date_precision: 'year', death_anniversary_lunar: '05-15' }), '2023-01-01', '2026-12-31');
    assert.deepEqual(recorded.map((date) => date.slice(0, 4)), ['2025', '2026'], 'chỉ biết năm mất: bỏ các năm trước năm mất');
});

test('không có sinh nhật trước ngày sinh', async () => {
    const person = { id: 1, display_name: 'Bé An', is_living: 1, birth_date: '2025-03-04', birth_date_precision: 'exact' };
    assert.deepEqual(await datesOf(person, '2023-01-01', '2026-12-31'), ['2025-03-04', '2026-03-04']);
});

test('ngày giỗ ghi dạng cũ "15/8" (ngày/tháng) hiểu như trợ lý; ghi hỏng thì lấy theo ngày mất', async () => {
    assert.deepEqual(await datesOf(dead({ death_anniversary_lunar: '15/8' }), '2026-01-01', '2026-12-31'), [calendar.convertLunar2SolarDate(15, 8, 2026)]);
    const byDeath = await datesOf(dead({ death_date: '1999-11-20' }), '2026-01-01', '2026-12-31');
    assert.equal(byDeath.length, 1);
    assert.deepEqual(await datesOf(dead({ death_date: '1999-11-20', death_anniversary_lunar: '13-40' }), '2026-01-01', '2026-12-31'), byDeath);
});
