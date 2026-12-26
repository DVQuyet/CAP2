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
    const connect = db.getConnection;
    state.steps = [];
    db.getConnection = async () => {
        const conn = await connect();
        for (const key of ['beginTransaction', 'commit', 'rollback', 'release']) {
            const original = conn[key];
            conn[key] = () => {
                state.steps.push(key);
                return original();
            };
        }
        return conn;
    };
    state.insert('manager_tasks', { id: 1, event_id: 5 }, { id: 2, event_id: 6 });
    return state;
}

const remove = (state, id) => call(state, controller.deleteManagerEvent, 20, { params: { id }, query: { clan_id: 7 } });
const links = state => state.all('SELECT event_id FROM manager_tasks ORDER BY id').map(row => row.event_id);

test('xóa sự kiện chỉ gỡ liên kết việc tương ứng rồi commit', async (t) => {
    const state = setup(t);
    const res = await remove(state, '5');
    assert.equal(res.statusCode, 200);
    assert.deepEqual(links(state), [null, 6]);
    assert.deepEqual(state.all('SELECT id FROM events'), [{ id: 6 }]);
    assert.deepEqual(state.steps, ['beginTransaction', 'commit', 'release']);
});

test('chọn họ khác qua query không mở quyền xóa', async (t) => {
    const state = setup(t);
    assert.equal((await remove(state, 6)).statusCode, 404);
    assert.deepEqual(links(state), [5, 6]);
    assert.deepEqual(state.steps, ['beginTransaction', 'rollback', 'release']);
});

test('mã không hợp lệ trả kết nối trước khi mở giao dịch', async (t) => {
    const state = setup(t);
    assert.equal((await remove(state, 'x')).statusCode, 400);
    assert.deepEqual(state.steps, ['release']);
    assert.deepEqual(links(state), [5, 6]);
});

test('DELETE hỏng sau khi gỡ việc thì phục hồi liên kết và chỉ release một lần', async (t) => {
    const state = setup(t);
    t.mock.method(console, 'error', () => {});
    state.fail = /^DELETE FROM events/;
    const res = await remove(state, 5);
    assert.equal(res.statusCode, 500);
    assert.doesNotMatch(res.body.message, /giả lập/);
    assert.deepEqual(links(state), [5, 6]);
    assert.deepEqual(state.steps, ['beginTransaction', 'rollback', 'release']);
});
