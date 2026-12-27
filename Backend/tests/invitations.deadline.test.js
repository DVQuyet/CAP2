process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const jwt = require('jsonwebtoken');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const { acceptInvitation, verifyInvitation, listInvitations } = require('../src/modules/invitations/invitation.controller');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');

const email = 'tk12@example.test';
const password = 'Matkhau4789!';
const token = 'a'.repeat(40);
const spare = 'b'.repeat(40);
const deadline = new Date('2030-01-01T12:00:00').getTime();
const revisions = () => [getTreeRevision(3), getTreeRevision(7)];
const social = () => handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });

function setup(t, waitFor) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.sqlite.exec(`
        UPDATE accounts SET status = 'pending', password = 'old-hash', email = ' TK12@example.test ' WHERE id = 12;
        DELETE FROM account_clans WHERE account_id = 12;
        CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
            avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id));
    `);
    state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' });
    const pending = { email, clan_id: 3, status: 'pending' };
    state.insert('invitations',
        { ...pending, token_hash: hashInviteToken(spare), role: 'member', generation: 4, expires_at: '2099-01-01 00:00:00' },
        { ...pending, token_hash: hashInviteToken(token), role: 'manager', generation: 8, expires_at: '2030-01-01 12:00:00' });
    state.before = sql => {
        if (waitFor?.test(sql)) t.mock.timers.setTime(deadline);
    };
    const events = [];
    const accept = value => call(state, acceptInvitation, null, {
        body: { token: value, password, confirm_password: password }, events,
    });
    const snapshot = () => ({
        account: state.all('SELECT * FROM accounts WHERE id = 12'),
        links: state.all('SELECT * FROM account_clans WHERE account_id = 12'),
        providers: state.all('SELECT * FROM user_auth_providers'),
        invitations: state.all('SELECT * FROM invitations ORDER BY id'),
        revisions: revisions(),
    });
    return { state, accept, snapshot, events };
}

test('mật khẩu: mã hết hạn khi chờ thu hồi mã trùng, chỉ mã còn hạn được đổi cây', async t => {
    const { state, accept, snapshot, events } = setup(t, /^UPDATE invitations SET status = CASE/);
    const before = snapshot();
    const result = await accept(token);
    assert.equal(Date.now(), deadline);
    assert.equal(result.statusCode, 410);
    assert.equal(result.body.token, undefined);
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(events, []);
    assert.equal(state.sqlite.isTransaction, false);

    assert.equal((await accept(spare)).statusCode, 200);
    const saved = snapshot();
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'expired']);
    assert.notEqual(saved.revisions[0], before.revisions[0]);
    assert.equal(saved.revisions[1], before.revisions[1]);
    assert.equal((await accept(token)).statusCode, 410);
    assert.equal((await accept(spare)).statusCode, 409);
    assert.deepEqual(snapshot(), saved);
    assert.deepEqual(events.map(e => e.room), ['clan_3']);
});

test('Google: hết hạn lúc ghi nhà cung cấp, đọc lại tài khoản và nhận đúng mã còn hạn', async t => {
    const { accept, snapshot } = setup(t, /^INSERT INTO user_auth_providers/);
    const result = await social();
    assert.equal(Date.now(), deadline);
    assert.equal(result.user.role_id, 3);
    assert.equal(result.user.invite_generation, 4);
    assert.equal(result.treeClanId, 3);
    const saved = snapshot();
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'expired']);
    assert.equal(saved.providers.length, 1);
    assert.equal((await social()).treeClanId, undefined);
    assert.equal((await accept(token)).statusCode, 410);
    assert.equal((await accept(spare)).statusCode, 409);
    assert.deepEqual(snapshot().account, saved.account);
});

for (const method of ['Google', 'Mật khẩu']) {
    test(`${method}: hết hạn khi đối chiếu email cũ lần cuối, giữ tài khoản chờ và cả hai cây`, async t => {
        const { state, accept, snapshot, events } = setup(t, /^SELECT id FROM accounts WHERE email =/);
        state.sqlite.prepare('DELETE FROM invitations WHERE token_hash = ?').run(hashInviteToken(spare));
        const before = snapshot();
        if (method === 'Google') assert.deepEqual(await social(), { accountPending: true });
        else assert.equal((await accept(token)).statusCode, 410);
        assert.equal(Date.now(), deadline);
        assert.deepEqual(snapshot(), before);
        assert.equal(state.sqlite.isTransaction, false);
        const checked = await call(state, verifyInvitation, null, { query: { token } });
        assert.equal(checked.statusCode, 410);
        assert.equal(checked.body.used, false);
        assert.equal((await accept(token)).statusCode, 410);
        before.invitations[0].status = 'expired';
        assert.deepEqual(snapshot(), before);
        assert.deepEqual(events, []);
    });
}

for (const method of ['Google', 'Mật khẩu']) {
    test(`${method}: mã trùng thiếu tháng hoặc ngày vẫn báo 410 sau khi nhận mã còn hạn`, async t => {
        const { state, snapshot, accept, events } = setup(t);
        const extra = 'c'.repeat(40);
        state.sqlite.prepare("UPDATE invitations SET expires_at = '2099-00-15 00:00:00' WHERE token_hash = ?")
            .run(hashInviteToken(token));
        state.insert('invitations', {
            email, token_hash: hashInviteToken(extra), role: 'manager', clan_id: 3,
            status: 'pending', expires_at: '2099-12-00 00:00:00',
        });
        const before = snapshot();
        for (const value of [extra, token]) assert.equal((await accept(value)).statusCode, 410);
        assert.deepEqual(snapshot(), before);
        if (method === 'Google') {
            const result = await social();
            assert.equal(result.treeClanId, 3);
            assert.equal(result.user.invite_generation, 4);
            assert.equal((await social()).treeClanId, undefined);
        } else {
            assert.equal((await accept(spare)).statusCode, 200);
            assert.deepEqual(events.map(e => e.room), ['clan_3']);
        }
        const saved = snapshot();
        assert.equal(saved.account[0].role_id, 3);
        assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'expired', 'expired']);
        for (const value of [extra, token, extra, token]) assert.equal((await accept(value)).statusCode, 410);
        assert.equal((await accept(spare)).statusCode, 409);
        assert.deepEqual(snapshot(), saved);
    });
}

test('Google: mã quản lý vừa hết hạn, nhận mã thành viên và đăng nhập lại giữ quyền quản trị cũ', async t => {
    const { state, snapshot, accept, events } = setup(t);
    state.sqlite.exec('UPDATE accounts SET role_id = 1 WHERE id = 12');
    t.mock.timers.setTime(deadline);
    const initial = await social();
    assert.equal(initial.treeClanId, 3);
    assert.equal(initial.user.invite_generation, 4);
    const saved = snapshot();
    assert.equal(saved.account[0].role_id, 1);
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'expired']);
    for (let i = 0; i < 3; i++) {
        const result = i === 0 ? initial : await social();
        assert.equal(result.user.role_id, 1);
        assert.equal(jwt.verify(result.token, process.env.JWT_SECRET).role_id, 1);
        if (i > 0) assert.equal(result.treeClanId, undefined);
        assert.equal((await accept(token)).statusCode, 410);
        assert.equal((await accept(spare)).statusCode, 409);
    }
    const after = snapshot();
    assert.deepEqual(after.account, saved.account);
    assert.deepEqual(after.invitations, saved.invitations);
    assert.deepEqual(after.links, saved.links);
    assert.deepEqual(after.revisions, saved.revisions);
    assert.equal(after.providers.length, 1);
    assert.deepEqual(events, []);
});

function unreadableDeadline(t) {
    const fixture = setup(t);
    fixture.state.sqlite.exec("UPDATE invitations SET expires_at = '2031-00-00 00:00:00'");
    return fixture;
}

test('ngày hết hạn cũ không đọc được: danh sách, kiểm tra và nhận lại cùng báo hết hạn', async t => {
    const { state, accept, events, snapshot } = unreadableDeadline(t);
    const before = snapshot();
    const list = await call(state, listInvitations, 20);
    assert.deepEqual(list.body.invitations.map(i => i.status), ['expired', 'expired']);
    const checked = await call(state, verifyInvitation, null, { query: { token } });
    assert.equal(checked.statusCode, 410);
    assert.equal(checked.body.expired, true);
    for (const value of [token, spare, token]) {
        assert.equal((await accept(value)).statusCode, 410);
    }
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(events, []);
});

test('Google: sau mã lỗi ngày, mã còn hạn khác họ không thể kích hoạt tài khoản cũ', async t => {
    const { state, snapshot, accept, events } = setup(t);
    state.sqlite.prepare("UPDATE invitations SET expires_at = '2099-00-00 00:00:00' WHERE token_hash = ?")
        .run(hashInviteToken(token));
    state.sqlite.prepare('UPDATE invitations SET clan_id = 7 WHERE token_hash = ?').run(hashInviteToken(spare));
    const before = snapshot();
    for (let i = 0; i < 2; i++) {
        assert.deepEqual(await social(), { accountPending: true });
        assert.equal((await accept(token)).statusCode, 410);
        assert.equal((await accept(spare)).body.code, 'ACCOUNT_IN_OTHER_CLAN');
    }
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(events, []);
});

test('Google: không kích hoạt tài khoản cũ bằng mã không đọc được ngày hết hạn', async t => {
    const { snapshot } = unreadableDeadline(t);
    const before = snapshot();
    assert.deepEqual(await social(), { accountPending: true });
    assert.deepEqual(snapshot(), before);
});
