const test = require('node:test');
const assert = require('node:assert/strict');
const { getSocketAuthToken, authenticateSocket, authenticateToken } = require('../src/socket/socketAuth');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const db = require('../src/config/db');

function setup(t, handler) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T17:00:00Z') });
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    return createMockDb(handler);
}

function login(t, handler) {
    const secret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'd3-socket-test';
    invalidateAccountCache();
    t.after(() => {
        invalidateAccountCache();
        if (secret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = secret;
    });
    setup(t, sql => {
        if (sql.includes('FROM archived_members')) return [[]];
        if (sql.includes('FROM accounts WHERE')) return [[{ role_id: 3, status: 'active' }]];
        return handler(sql);
    });
    return data => jwt.sign(data, process.env.JWT_SECRET, { expiresIn: '1h' });
}

test('ưu tiên token bắt tay, chỉ dùng Bearer khi thiếu token', () => {
    const headers = { authorization: 'Bearer header' };
    assert.equal(getSocketAuthToken({ handshake: { auth: { token: 'socket' }, headers } }), 'socket');
    assert.equal(getSocketAuthToken({ handshake: { auth: { token: '' }, headers } }), 'header');
    assert.equal(getSocketAuthToken({ handshake: { headers: { authorization: 'Basic x' } } }), null);
    assert.equal(getSocketAuthToken({}), null);
});

test('token đăng ký không gắn tài khoản không được vào phòng', async t => {
    const sign = login(t, assert.fail);
    const result = await authenticateToken(sign({ email: 'a@example.test' }));
    assert.equal(result.status, 401);
    assert.equal(result.context, undefined);
});

test('quyền cũ trong token bị thay bằng quyền hiện tại và ngữ cảnh từ DB', async t => {
    const context = { account_id: 12, clan_id: 3, person_id: 112 };
    const sign = login(t, () => [[context]]);
    const socket = { handshake: { auth: { token: sign({ account_id: '12', role_id: 1 }) } } };
    const next = t.mock.fn();
    await authenticateSocket(socket, next);
    assert.deepEqual(next.mock.calls.map(c => c.arguments), [[]]);
    assert.equal(socket.user.account_id, 12);
    assert.equal(socket.user.role_name, 'member');
    assert.deepEqual(socket.accountContext, context);
});

test('tài khoản biến mất giữa hai lần đọc không nhận ngữ cảnh', async t => {
    const sign = login(t, () => [[]]);
    const result = await authenticateToken(sign({ id: 12 }));
    assert.equal(result.status, 401);
    assert.equal(result.user, undefined);
});

test('lỗi tra ngữ cảnh không gắn user và không lộ chi tiết DB', async t => {
    t.mock.method(console, 'error', () => {});
    const sign = login(t, () => { throw new Error('db detail'); });
    const socket = { handshake: { auth: { token: sign({ id: 12 }) } } };
    const next = t.mock.fn();
    await authenticateSocket(socket, next);
    assert.equal(next.mock.callCount(), 1);
    assert.equal(next.mock.calls[0].arguments[0].message, 'Socket authentication unavailable');
    assert.equal(socket.user, undefined);
});

test('tài khoản nhiều liên kết dòng họ: socket chọn cùng thứ tự với API (liên kết id nhỏ nhất)', async t => {
    const seen = [];
    const sign = login(t, (sql) => { seen.push(sql); return [[{ account_id: 12, clan_id: 3, person_id: 112 }]]; });
    const result = await authenticateToken(sign({ id: 12 }));
    assert.equal(result.context.clan_id, 3);
    assert.equal(seen.length, 1);
    assert.match(seen[0], /LEFT JOIN account_clans ac ON ac\.account_id = a\.id AND ac\.status = 'active'/);
    assert.match(seen[0], /WHERE a\.id = \? ORDER BY ac\.id ASC LIMIT 1$/);
    assert.match(seen[0], /^SELECT a\.id AS account_id, COALESCE\(p\.id, ac\.person_id\) AS person_id, COALESCE\(p\.clan_id, ac\.clan_id\) AS clan_id /);
});
