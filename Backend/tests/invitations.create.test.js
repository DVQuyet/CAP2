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

test('tài khoản vừa kích hoạt trước khi lấy khóa dòng họ thì không phát thêm link hoặc gửi thư', async t => {
    const sent = [];
    const state = setup(t, async message => sent.push(message));
    t.after(() => state.sqlite.close());
    state.insert('accounts', { id: 80, email: ' MOI@example.test ', status: 'pending', profile_completed: 0 });
    state.insert('invitations', { email: EMAIL, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' });
    // Mô phỏng giao dịch nhận link cũ vừa commit trong lúc yêu cầu mời lại đang xử lý.
    state.before = sql => {
        if (/^SET TRANSACTION/.test(sql)) {
            state.sqlite.exec(`
                UPDATE accounts SET status = 'active' WHERE id = 80;
                UPDATE invitations SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = 1;
            `);
        }
    };
    const res = await invite(state);
    assert.equal(res.statusCode, 409);
    assert.deepEqual(statuses(state), ['accepted']);
    assert.equal(sent.length, 0);
    assert.equal(state.sqlite.isTransaction, false);
});

test('họ đã bị xóa trước khi khóa thì không thu hồi link cũ hay gửi thư mới', async t => {
    const sent = [];
    const state = setup(t, async message => sent.push(message));
    t.after(() => state.sqlite.close());
    state.insert('invitations', { email: EMAIL, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' });
    state.before = sql => {
        if (/^SET TRANSACTION/.test(sql)) state.sqlite.exec('DELETE FROM clans WHERE id = 3');
    };
    const res = await invite(state);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(statuses(state), ['pending']);
    assert.equal(sent.length, 0);
    assert.equal(state.sqlite.isTransaction, false);
});

test('mời lại khi link cũ vừa hết hạn trong lúc chờ khóa vẫn giữ trạng thái hết hạn', async t => {
    const state = setup(t, async () => {});
    t.after(() => state.sqlite.close());
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.insert('invitations', { email: EMAIL, clan_id: 3, status: 'pending', expires_at: '2030-01-01 12:00:00' });
    state.before = sql => {
        if (/^SET TRANSACTION/.test(sql)) t.mock.timers.setTime(deadline);
    };
    assert.equal((await invite(state)).statusCode, 201);
    assert.equal(Date.now(), deadline);
    assert.deepEqual(statuses(state), ['expired', 'pending']);
});
