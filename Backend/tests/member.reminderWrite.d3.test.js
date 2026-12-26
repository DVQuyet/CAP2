const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { createReminder } = require('../src/modules/member/memberNotification.controller');

const input = { title: '  Họp dòng họ  ', date: '2026-12-26', clan_id: 7 };

function setup(t) {
    const pool = require('../src/config/db');
    const { query, getConnection } = pool;
    t.after(() => Object.assign(pool, { query, getConnection }));
    const db = seedTwoClans(createSqliteDb());
    t.after(() => db.sqlite.close());
    const events = () => db.all('SELECT * FROM events');
    const create = (body, id = 12) => call(db, createReminder, id, { body });
    return { db, events, create };
}

test('ghi đúng họ người gọi, trả lại id đã lưu và chuẩn hóa tiêu đề', async (t) => {
    const { create, events } = setup(t);
    const res = await create({ ...input, note: 'Phòng số một' });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.reminder, {
        id: 1, title: 'Họp dòng họ', event_date: input.date, description: 'Phòng số một',
    });
    assert.deepEqual(events(), [{ clan_id: 3, ...res.body.reminder }]);
});

test('thiếu tiêu đề hoặc ngày thì không ghi sự kiện', async (t) => {
    const { create, events } = setup(t);
    for (const body of [{ title: input.title }, { date: input.date }]) {
        assert.equal((await create(body)).statusCode, 400);
    }
    assert.deepEqual(events(), []);
});

test('tài khoản không liên kết không thể dùng clan_id trong body để tạo lịch', async (t) => {
    const { db, create, events } = setup(t);
    db.insert('accounts', { id: 90, role_id: 3 });
    const res = await create(input, 90);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /chưa liên kết/);
    assert.deepEqual(events(), []);
});

test('lỗi INSERT không trả id hoặc thông tin lỗi DB', async (t) => {
    const { db, create, events } = setup(t);
    t.mock.method(console, 'error', () => {});
    db.fail = /INSERT INTO events/;
    const res = await create(input);
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { success: false, message: 'Lỗi tạo reminder' });
    assert.deepEqual(events(), []);
});
