// unread_count là tổng số chưa đọc của tài khoản, không phải số chưa đọc trong trang đang trả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { getNotifications } = require('../src/modules/member/memberNotification.controller');

test('còn thông báo chưa đọc ở trang sau thì unread_count vẫn tính đủ', async () => {
    const mock = createMockDb((sql) => {
        if (/COUNT\(\*\)/.test(sql)) return [[{ total: 60 }]];
        if (/FROM notifications/.test(sql)) return [[{ id: 3, is_read: 0 }, { id: 2, is_read: 1 }, { id: 1, is_read: 0 }]];
        if (/FROM accounts/.test(sql)) return [[{ account_id: 5, person_id: 50 }]];
        return [[]];
    });
    const res = mockRes();
    await getNotifications({ user: { id: 5 }, query: { limit: '2' } }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.notifications.length, 2);
    assert.equal(res.body.has_more, true);
    assert.equal(res.body.unread_count, 60);
    const [count] = mock.find(/COUNT\(\*\)/);
    assert.match(count.sql, /is_read = 0 AND \(receiver_account_id = \? OR/);
    assert.deepEqual(count.params, [5, 50]);
});
