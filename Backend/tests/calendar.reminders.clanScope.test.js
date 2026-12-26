// Q-8: API chạy nhắc lịch — manager chỉ xử lý dòng họ của mình, admin chạy toàn hệ thống.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');

const rows = [1, 2].map((id) => ({
    id, clan_id: id, title: `Sự kiện ${id}`, event_date: '2099-01-01', visibility: 'personal',
    creator_account_id: 9, reminder_days: 3,
}));

// Giả lập DB có 2 dòng họ; truy vấn chỉ trả sự kiện khớp điều kiện clan_id nếu câu SQL có lọc.
const setup = () => createMockDb((sql, params) => {
    if (/FROM calendar_events WHERE reminder_sent_at IS NULL/.test(sql)) {
        return [/AND clan_id = \?/.test(sql) ? rows.filter((r) => r.clan_id === params[0]) : rows];
    }
    if (/^SELECT \* FROM calendar_events WHERE id/.test(sql)) return [rows.filter((r) => r.id === params[0])];
    if (/SELECT p\.clan_id FROM accounts a LEFT JOIN people p/.test(sql)) return [[{ clan_id: params[0] === 100 ? 1 : null }]];
    if (/^UPDATE calendar_events SET reminder_sent_at = NOW\(\)/.test(sql)) return [{ affectedRows: 1 }];
    return [[]];
});

const touchedIds = (mock) => mock.find(/^UPDATE calendar_events SET reminder_sent_at = NOW\(\)/).map((c) => c.params[0]);

test('manager dòng A chỉ xử lý nhắc nhở của dòng A, không chạm dòng B', async () => {
    const mock = setup();
    const res = mockRes();
    await calendar.runDueReminders({ user: { id: 100, role: 'manager', role_id: 2 } }, res);
    assert.strictEqual(res.statusCode, 200);
    assert.deepStrictEqual(touchedIds(mock), [1]);
    assert.deepStrictEqual(res.body.summary.map((s) => s.event_id), [1]);
});

test('admin chạy toàn hệ thống: xử lý nhắc nhở của mọi dòng họ', async () => {
    const mock = setup();
    const res = mockRes();
    await calendar.runDueReminders({ user: { id: 1, role: 'admin', role_id: 1 } }, res);
    assert.strictEqual(res.statusCode, 200);
    assert.deepStrictEqual(touchedIds(mock), [1, 2]);
});

test('manager không xác định được dòng họ: 404 và không chạm sự kiện nào', async () => {
    const mock = setup();
    const res = mockRes();
    await calendar.runDueReminders({ user: { id: 555, role: 'manager', role_id: 2 } }, res);
    assert.strictEqual(res.statusCode, 404);
    assert.deepStrictEqual(touchedIds(mock), []);
});
