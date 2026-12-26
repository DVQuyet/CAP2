require('./setup.env');
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { verifyJwt } = require('../src/config/jwt');

test('verifyJwt chỉ nhận đúng thuật toán HS256 mà ứng dụng ký', () => {
    const sign = (options) => jwt.sign({ id: 1 }, process.env.JWT_SECRET, options);
    assert.equal(verifyJwt(sign()).id, 1);
    assert.throws(() => verifyJwt(sign({ algorithm: 'HS512' })), /invalid algorithm/);
    assert.throws(() => verifyJwt(sign({ expiresIn: -10 })), /expired/);
});
