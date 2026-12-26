// Tạo lời mời: thu hồi lời mời cũ và tạo mới trong một transaction; gửi thư lỗi thì lời mời không còn hiệu lực.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const mail = require('../src/shared/utils/email');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const invitation = require('../src/modules/invitations/invitation.controller');

const EMAIL = 'moi@example.test';
const statuses = (state) => state.all('SELECT status FROM invitations ORDER BY id').map((row) => row.status);
const invite = (state) => call(state, invitation.createInvitation, 20, { body: { email: EMAIL, role: 'member', generation: 2 } });

function setup(t, sendMail) {
    t.mock.method(mail, 'isSmtpConfigured', () => true);
    t.mock.method(mail, 'sendMail', sendMail);
    t.mock.method(console, 'error', () => {});
    return seedTwoClans(createSqliteDb());
}

test('mời lại: lời mời cũ bị thu hồi, chỉ còn một lời mời hiệu lực', async (t) => {
    const state = setup(t, async () => {});
    assert.equal((await invite(state)).statusCode, 201);
    assert.equal((await invite(state)).statusCode, 201);
    assert.deepEqual(statuses(state), ['revoked', 'pending']);
});

test('ghi lời mời mới hỏng thì lời mời cũ vẫn còn hiệu lực', async (t) => {
    const state = setup(t, async () => {});
    await invite(state);
    state.fail = /^INSERT INTO invitations/;
    assert.equal((await invite(state)).statusCode, 500);
    assert.deepEqual(statuses(state), ['pending']);
});

test('gửi thư lỗi: báo lỗi rõ và không để lại lời mời đang chờ', async (t) => {
    const state = setup(t, async () => { throw new Error('SMTP down'); });
    const res = await invite(state);
    assert.equal(res.statusCode, 502);
    assert.equal(res.body.code, 'INVITE_EMAIL_FAILED');
    assert.equal(res.body.invite_link, undefined);
    assert.deepEqual(statuses(state), ['revoked']);
});
