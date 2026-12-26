const test = require('node:test');
const assert = require('node:assert/strict');
const controller = require('../src/modules/manager/eventTask.controller');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const db = require('../src/config/db');

function setup(t) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T17:00:00Z') });
    const { query, getConnection } = db;
    const state = seedTwoClans(createSqliteDb());
    t.after(() => {
        Object.assign(db, { query, getConnection });
        state.sqlite.close();
    });
    state.sqlite.exec(`
        ALTER TABLE events ADD COLUMN start_date TEXT;
        ALTER TABLE events ADD COLUMN end_date TEXT;
        ALTER TABLE events ADD COLUMN status TEXT;
    `);
    state.insert('events', { id: 5, clan_id: 3, title: 'Họp mặt' }, { id: 6, clan_id: 7, title: 'Họ khác' });
    return state;
}

const update = (state, id, extra = {}) => call(state, controller.updateManagerEvent, 20, {
    params: { id }, body: { title: '  Đón khách  ', start_date: '2026-11-21', clan_id: 7, ...extra },
});

test('đúng nửa đêm Việt Nam, sự kiện một ngày chuyển sang đang diễn ra', async (t) => {
    const state = setup(t);
    assert.equal((await update(state, 5)).statusCode, 200);
    assert.deepEqual(state.all('SELECT title, clan_id, status, end_date FROM events WHERE id = 5'), [
        { title: 'Đón khách', clan_id: 3, status: 'ongoing', end_date: '2026-11-21' },
    ]);
});

test('không sửa được sự kiện họ khác dù gửi đúng clan_id của họ đó', async (t) => {
    const state = setup(t);
    assert.equal((await update(state, 6)).statusCode, 404);
    assert.equal(state.all('SELECT title FROM events WHERE id = 6')[0].title, 'Họ khác');
});

test('kết thúc trước khi bắt đầu và tên toàn khoảng trắng không ghi đè sự kiện', async (t) => {
    const state = setup(t);
    for (const input of [{ end_date: '2026-11-20' }, { title: '   ' }]) {
        assert.equal((await update(state, 5, input)).statusCode, 400);
    }
    assert.equal(state.all('SELECT title FROM events WHERE id = 5')[0].title, 'Họp mặt');
});

test('lỗi ghi không trả nội dung lỗi DB cho người gọi', async (t) => {
    const state = setup(t);
    t.mock.method(console, 'error', () => {});
    state.fail = /^UPDATE events SET title/;
    const res = await update(state, 5);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.success, false);
    assert.doesNotMatch(res.body.message, /giả lập/);
});
