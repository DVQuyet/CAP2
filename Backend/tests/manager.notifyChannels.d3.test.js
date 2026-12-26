const test = require('node:test');
const assert = require('node:assert/strict');
const { notifyAssignment } = require('../src/modules/manager/notification.service');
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
    state.sent = [];
    state.io = { to: room => ({ emit: (name, payload) => state.sent.push({ room, name, payload }) }) };
    return state;
}

const notify = (state, emit) => notifyAssignment({ account_id: 12 }, 9, 5,
    { title: 'Đón đoàn', description: 'Sảnh chính' }, () => state.io, emit);

test('đường dẫn và mã việc trong thông báo đã lưu khớp cả hai sự kiện socket', async (t) => {
    const state = setup(t);
    assert.equal(await notify(state), true);
    const [row] = state.all('SELECT * FROM notifications');
    assert.equal(row.receiver_account_id, 12);
    assert.equal(row.link_url, '/user/tasks?taskId=9');
    assert.match(row.message, /Đón đoàn/);
    assert.deepEqual(state.sent.map(e => [e.room, e.name, e.payload.task_id]), [
        ['account_12', 'new_notification', 9], ['account_12', 'task_assigned', 9],
    ]);
    assert.equal(state.sent[0].payload.link_url, row.link_url);
    assert.equal(state.sent[1].payload.assigned_at, '2026-11-20T17:00:00.000Z');
    assert.equal(state.sent[1].payload.due_date, null);
});

test('không lưu được thông báo vẫn gửi cả hai sự kiện', async (t) => {
    const state = setup(t);
    t.mock.method(console, 'error', () => {});
    state.fail = /^INSERT INTO notifications/;
    assert.equal(await notify(state), false);
    assert.deepEqual(state.sent.map(e => e.name), ['new_notification', 'task_assigned']);
    assert.deepEqual(state.all('SELECT * FROM notifications'), []);
});

test('kênh thông báo riêng lỗi không chặn socket cập nhật việc', async (t) => {
    const state = setup(t);
    t.mock.method(console, 'error', () => {});
    const emit = t.mock.fn(async () => { throw new Error('offline'); });
    assert.equal(await notify(state, emit), true);
    assert.equal(emit.mock.calls[0].arguments[0], 12);
    assert.deepEqual(state.sent.map(e => e.name), ['task_assigned']);
});

test('không có socket vẫn ghi nhận thông báo thành công', async (t) => {
    const state = setup(t);
    state.io = null;
    assert.equal(await notify(state), true);
    assert.deepEqual(state.all('SELECT receiver_account_id FROM notifications'), [{ receiver_account_id: 12 }]);
});
