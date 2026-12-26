const test = require('node:test');
const assert = require('node:assert/strict');
const { buildManagerEventsForCalendar: list } = require('../src/modules/calendar/managerCalendarEvents.service');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const db = require('../src/config/db');

function setup(t) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T17:00:00Z') });
    const { query, getConnection } = db;
    const state = seedTwoClans(createSqliteDb());
    t.after(() => {
        Object.assign(db, { query, getConnection });
        state.sqlite.close();
    });
    state.sqlite.exec('ALTER TABLE events ADD COLUMN start_date TEXT');
    state.sqlite.exec('ALTER TABLE events ADD COLUMN end_date TEXT');
    return state;
}

const range = { clanId: 3, from: '2026-11-20', to: '2026-11-22', today: '2026-11-21' };

test('cắt hai đầu khoảng xem, giữ mốc gốc và ID riêng cho từng ngày', async (t) => {
    const state = setup(t);
    state.insert('events', { id: 8, clan_id: 3, start_date: '1900-01-01', end_date: '2099-12-31' });
    const days = await list(range);
    assert.deepEqual(days.map(day => day.date), ['2026-11-20', '2026-11-21', '2026-11-22']);
    assert.equal(new Set(days.map(day => day.id)).size, 3);
    for (const day of days) {
        assert.equal(day.start_date, '1900-01-01');
        assert.equal(day.end_date, '2099-12-31');
        assert.equal(day.status, 'ongoing');
        assert.equal(day.can_edit, false);
        assert.equal(day.can_delete, false);
    }
});

test('bản ghi chỉ có event_date lấy cả hai biên, bỏ ngày ngoài khoảng và họ khác', async (t) => {
    const state = setup(t);
    state.insert('events',
        { id: 1, clan_id: 3, event_date: range.from },
        { id: 2, clan_id: 3, event_date: range.to },
        { id: 3, clan_id: 7, event_date: range.today },
        { id: 4, clan_id: 3, event_date: '2026-11-19' },
        { id: 5, clan_id: 3, event_date: null });
    const days = await list(range);
    assert.deepEqual(days.map(day => [day.manager_event_id, day.status]), [[1, 'ended'], [2, 'upcoming']]);
});

test('ngày kết thúc đúng hôm nay vẫn đang diễn ra, giữ mô tả có dấu', async (t) => {
    const state = setup(t);
    state.insert('events', { clan_id: 3, start_date: range.from, end_date: range.today, description: 'Họp mặt' });
    const days = await list({ ...range, from: range.today });
    assert.deepEqual(days.map(day => [day.date, day.note, day.status]), [[range.today, 'Họp mặt', 'ongoing']]);
});

test('thiếu họ hoặc biên ngày thì không truy vấn', async (t) => {
    const state = setup(t);
    state.fail = /./;
    for (const key of ['clanId', 'from', 'to']) assert.deepEqual(await list({ ...range, [key]: null }), []);
});
