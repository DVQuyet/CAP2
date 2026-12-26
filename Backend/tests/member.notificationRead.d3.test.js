const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { markNotificationRead, markAllNotificationsRead } = require('../src/modules/member/memberNotification.controller');

function setup(t) {
    const pool = require('../src/config/db');
    const { query, getConnection } = pool;
    t.after(() => Object.assign(pool, { query, getConnection }));
    const db = seedTwoClans(createSqliteDb());
    t.after(() => db.sqlite.close());
    db.insert('notifications',
        { id: 1, receiver_person_id: 112 },
        { id: 2, receiver_account_id: 12 },
        { id: 3, receiver_account_id: 70, receiver_person_id: 112 },
        { id: 4, receiver_person_id: 113 });
    const readIds = () => db.all('SELECT id FROM notifications WHERE is_read = 1 ORDER BY id').map(n => n.id);
    const mark = id => call(db, markNotificationRead, 12, { params: { id } });
    return { db, mark, readIds };
}

test('đọc lại thông báo cũ chỉ có person_id không làm thay đổi các dòng khác', async (t) => {
    const { mark, readIds } = setup(t);
    assert.equal((await mark('1')).body.success, true);
    await mark(1);
    assert.deepEqual(readIds(), [1]);
});

test('không phân biệt id lạ và id ngoài quyền qua phản hồi', async (t) => {
    const { mark, readIds } = setup(t);
    const missing = await mark(999);
    for (const id of [3, 4]) {
        const res = await mark(id);
        assert.equal(res.statusCode, missing.statusCode);
        assert.deepEqual(res.body, missing.body);
    }
    assert.deepEqual(readIds(), []);
});

test('id âm, lẻ hoặc ghép chữ bị chặn trước khi cập nhật', async (t) => {
    const { mark, readIds } = setup(t);
    for (const id of ['-1', '1.5', '1x', '0']) assert.equal((await mark(id)).statusCode, 400);
    assert.deepEqual(readIds(), []);
});

test('đọc tất cả chỉ thay đổi hai kiểu địa chỉ thuộc tài khoản', async (t) => {
    const { db, readIds } = setup(t);
    const res = await call(db, markAllNotificationsRead, 12);
    assert.deepEqual(res.body, { success: true, updated: 2 });
    assert.deepEqual(readIds(), [1, 2]);
});

test('lỗi ghi ở cả hai thao tác trả 500 và giữ nguyên trạng thái', async (t) => {
    const { db, mark, readIds } = setup(t);
    db.fail = /^UPDATE notifications/;
    t.mock.method(console, 'error', () => {});
    for (const res of [await mark(1), await call(db, markAllNotificationsRead, 12)]) {
        assert.equal(res.statusCode, 500);
        assert.equal(res.body.success, false);
        assert.doesNotMatch(res.body.message, /giả lập/);
    }
    assert.deepEqual(readIds(), []);
});
