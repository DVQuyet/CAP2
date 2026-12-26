// Token đăng ký mạng xã hội chỉ nhận đúng thuật toán và đúng loại mà máy chủ ký.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { verifySocialRegistrationToken } = require('../src/modules/auth/socialAuth.service');

const PAYLOAD = { type: 'social_registration', provider: 'google', providerId: '9', email: 'An@Example.org' };
const sign = (payload, options) => jwt.sign(payload, process.env.JWT_SECRET, options);

test('token đúng thì đọc được; sai thuật toán, sai loại hoặc rỗng thì từ chối', () => {
    assert.equal(verifySocialRegistrationToken(sign(PAYLOAD)).email, 'an@example.org');
    assert.throws(() => verifySocialRegistrationToken(sign(PAYLOAD, { algorithm: 'HS512' })), /invalid algorithm/);
    assert.throws(() => verifySocialRegistrationToken(sign({ ...PAYLOAD, type: 'login' })), /không hợp lệ/);
    assert.throws(() => verifySocialRegistrationToken(''));
});
