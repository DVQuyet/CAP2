process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const { verifyInvitation, acceptInvitation } = require('../src/modules/invitations/invitation.controller');

const token = 't'.repeat(40);
const password = 'Matkhau4789!';
const body = { token, password, confirm_password: password };
const past = '2020-01-01 00:00:00';
const future = '2099-01-01 00:00:00';

for (const [status, accepted_at, expires_at, expected, used] of [
    ['accepted', past, past, 409, true],
    ['revoked', null, past, 409, false],
    ['pending', past, future, 409, true],
    ['expired', null, future, 410, false],
    ['pending', null, past, 410, false],
]) {
    test(`kiểm tra và nhận lại cùng kết luận khi lời mời ${status}, accepted_at=${accepted_at}`, async t => {
        const state = seedTwoClans(createSqliteDb());
        t.after(() => state.sqlite.close());
        state.insert('invitations', {
            email: 'tk12@example.test', clan_id: 3, token_hash: hashInviteToken(token), status, accepted_at, expires_at,
        });
        const verify = await call(state, verifyInvitation, null, { query: { token } });
        const accept = await call(state, acceptInvitation, null, { body });
        assert.equal(accept.statusCode, expected);
        assert.equal(verify.statusCode, expected);
        assert.equal(verify.body.message, accept.body.message);
        assert.equal(verify.body.used, used);
        assert.equal(verify.body.expired, expected === 410);
        assert.equal(accept.body.token, undefined);
        assert.equal(state.all('SELECT password FROM accounts WHERE id = 12')[0].password, null);
    });
}
