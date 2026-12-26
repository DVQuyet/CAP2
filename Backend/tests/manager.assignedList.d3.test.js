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
    state.insert('manager_tasks',
        { id: 1, title: 'Sắp ghế', manager_account_id: 20, clan_id: 3, event_id: 5 },
        { id: 2, title: 'Việc lẻ', manager_account_id: 20, clan_id: 3, event_id: null },
        { id: 3, title: 'Đón đoàn', manager_account_id: 77, clan_id: 7, event_id: 6 });
    state.insert('manager_task_assignments',
        { id: 8, task_id: 1, member_person_id: 112, member_account_id: 12 },
        { id: 9, task_id: 2, member_person_id: 113, member_account_id: 13 },
        { id: 10, task_id: 3, member_person_id: 170, member_account_id: 70 });
    return state;
}

const list = (state, query) => call(state, controller.getAssignedTasks, 20, { query });

test('lọc theo eventId trả đúng hồ sơ và tên sự kiện', async (t) => {
    const res = await list(setup(t), { eventId: '5' });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.map(row => [row.member_id, row.member_name, row.event_title]),
        [[112, 'Người Mười Hai', 'Họp mặt']]);
});

test('không lọc sự kiện vẫn có việc lẻ, bỏ qua họ trong query của quản lý', async (t) => {
    const res = await list(setup(t), { clan_id: 7 });
    assert.deepEqual(res.body.map(row => row.id).sort(), [8, 9]);
    assert.equal(res.body.find(row => row.id === 9).event_title, null);
});

test('gửi mã sự kiện họ khác không đọc được phân công', async (t) => {
    const res = await list(setup(t), { event_id: 6, clan_id: 7 });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, []);
});

test('lỗi đọc phân công trả 500 thay vì danh sách rỗng', async (t) => {
    const state = setup(t);
    t.mock.method(console, 'error', () => {});
    state.fail = /FROM manager_task_assignments a/;
    const res = await list(state, {});
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.success, false);
    assert.doesNotMatch(res.body.message, /giả lập/);
});
