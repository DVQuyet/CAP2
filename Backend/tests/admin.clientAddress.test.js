// Quản trị viên xem máy chủ nhận mình là địa chỉ nào để chỉnh TRUST_PROXY; người khác không xem được.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const adminRoutes = require('../src/modules/admin/admin.routes');

let server;
let base;
test.before(async () => {
    // id tài khoản = role_id cho gọn: 1 admin, 2 manager, 3 member.
    createMockDb((sql, params) => (/FROM accounts WHERE id = \?/.test(sql)
        ? [[{ id: params[0], role_id: params[0], status: 'active' }]] : [[]]));
    invalidateAccountCache();
    const app = express();
    app.set('trust proxy', 1);
    app.use('/api/admin', adminRoutes);
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${server.address().port}/api/admin/diagnostics/client-address`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

const call = (id) => fetch(base, {
    headers: {
        'X-Forwarded-For': '203.0.113.9, 198.51.100.7',
        ...(id ? { Authorization: `Bearer ${jwt.sign({ id }, process.env.JWT_SECRET)}` } : {}),
    },
});

test('admin nhận đúng kết quả describeClientAddress', async () => {
    const res = await call(1);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
        ip: '198.51.100.7', rateLimitKey: '198.51.100.7',
        forwardedFor: ['203.0.113.9', '198.51.100.7'], forwardedHops: 2, trustProxy: 1,
    });
});

test('chưa đăng nhập bị 401; manager và member bị 403', async () => {
    assert.equal((await call()).status, 401);
    assert.equal((await call(2)).status, 403);
    assert.equal((await call(3)).status, 403);
});
