process.env.JWT_SECRET = 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const db = require('../src/config/db');
const mail = require('../src/shared/utils/email');
const { createInvitation, acceptInvitation } = require('../src/modules/invitations/invitation.controller');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');

function fixture(t) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.sqlite.exec("UPDATE accounts SET status = 'pending', email = ' TK12@example.test ' WHERE id = 12");
    state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' });
    t.mock.method(mail, 'isSmtpConfigured', () => false);
    const events = [];
    const invite = () => call(state, createInvitation, 20, { body: { email: 'tk12@example.test' } });
    const accept = (token, password = 'Matkhau4789!') => call(state, acceptInvitation, null, {
        body: { token, password, confirm_password: password }, events,
    });
    const statuses = () => state.all('SELECT status FROM invitations ORDER BY id').map(row => row.status);
    return { state, events, invite, accept, statuses };
}

const tokenOf = res => new URL(res.body.invite_link).searchParams.get('token');

test('không có SMTP: lượt mời lại hoàn tất trước phản hồi đầu thì chỉ trả link còn dùng được', async t => {
    const { invite, accept, statuses, events } = fixture(t);
    const connection = await db.getConnection();
    const commit = connection.commit;
    let second;
    t.mock.method(db, 'getConnection', async () => connection, { times: 1 });
    // Giao dịch đầu đã ghi xong nhưng xác nhận COMMIT về chậm hơn lần gửi lại.
    t.mock.method(connection, 'commit', async () => {
        await commit();
        second = await invite();
    });
    const first = await invite();
    assert.equal(first.statusCode, 201);
    assert.equal(second.statusCode, 201);
    assert.deepEqual(statuses(), ['revoked', 'pending']);
    assert.equal(first.body.invitation.status, 'revoked');
    assert.match(first.body.message, /thu hồi/);
    assert.equal(first.body.invite_link, undefined);
    assert.equal(second.body.invitation.status, 'pending');
    assert.equal((await accept(tokenOf(second))).statusCode, 200);
    const revision = getTreeRevision(3);
    assert.equal((await invite()).statusCode, 409);
    assert.deepEqual(statuses(), ['revoked', 'accepted']);
    assert.equal(getTreeRevision(3), revision);
    assert.equal(events.length, 1);
});

test('không có SMTP: lỗi đọc lại thì không khẳng định link còn hạn, mời lại vẫn thay thế được', async t => {
    const { state, invite, statuses } = fixture(t);
    t.mock.method(console, 'error', () => {});
    state.fail = /^SELECT status, accepted_at, expires_at FROM invitations/;
    const first = await invite();
    assert.equal(first.statusCode, 201);
    assert.equal(first.body.invitation.status, null);
    assert.equal(first.body.invite_link, undefined);
    assert.match(first.body.message, /kiểm tra lại trạng thái/);
    assert.deepEqual(statuses(), ['pending']);
    state.fail = null;
    const next = await invite();
    assert.ok(tokenOf(next));
    assert.deepEqual(statuses(), ['revoked', 'pending']);
});
