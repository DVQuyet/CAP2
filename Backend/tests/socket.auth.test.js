require('./setup.env');
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const { signMediaToken, verifyJwt } = require('../src/config/jwt');
const { socketAuth } = require('../src/middleware/socketAuth');

let status = 'active';
test.beforeEach(() => {
    status = 'active';
    invalidateAccountCache();
    createMockDb((sql, params) => {
        if (/FROM accounts a/.test(sql)) return [[{ account_id: params[0], person_id: 5, clan_id: 9 }]];
        if (/FROM accounts/.test(sql)) return [[{ id: params[0], role_id: 3, status }]];
        return [[]];
    });
});

const sign = (payload, options) => jwt.sign(payload, process.env.JWT_SECRET, options);
const connect = async (token) => {
    const socket = { handshake: { auth: { token }, headers: {} } };
    const error = await new Promise((resolve) => { socketAuth(socket, resolve); });
    return { socket, message: error?.message || null };
};

test('token đăng nhập hợp lệ vào được, ngữ cảnh dòng họ lấy từ DB', async () => {
    const { socket, message } = await connect(sign({ id: 21, clan_id: 999 }, { expiresIn: '1h' }));
    assert.equal(message, null);
    assert.equal(socket.user.account_id, 21);
    assert.equal(socket.accountContext.clan_id, 9);
});

test('từ chối token xem ảnh, thiếu token, token hết hạn, tài khoản bị khóa', async () => {
    assert.match((await connect(signMediaToken(21))).message, /scope/);
    assert.match((await connect(undefined)).message, /required/);
    assert.match((await connect(sign({ id: 21 }, { expiresIn: -10 }))).message, /expired/);
    status = 'rejected';
    invalidateAccountCache();
    assert.match((await connect(sign({ id: 21 }))).message, /disabled/);
});

test('verifyJwt chỉ nhận đúng thuật toán HS256 mà ứng dụng ký', () => {
    assert.equal(verifyJwt(sign({ id: 1 })).id, 1);
    assert.throws(() => verifyJwt(sign({ id: 1 }, { algorithm: 'HS512' })), /invalid algorithm/);
});
