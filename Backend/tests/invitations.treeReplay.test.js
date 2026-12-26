process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const { acceptInvitation, verifyInvitation } = require('../src/modules/invitations/invitation.controller');
const { updateTreePerson } = require('../src/modules/genealogy/tree.controller');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');

const email = 'tk12@example.test';
const password = 'Matkhau4789!';
const first = 'a'.repeat(40);
const other = 'b'.repeat(40);
const revisions = () => [getTreeRevision(3), getTreeRevision(7)];
const accept = (state, token, events) => call(state, acceptInvitation, null, {
    body: { token, password, confirm_password: password }, events,
});

function fixture(t) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.insert('accounts', { id: 1, email: 'admin@example.test', role_id: 1 });
    state.sqlite.exec(`
        UPDATE accounts SET status = 'pending' WHERE id = 12;
        CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
            avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id));
    `);
    for (const clan_id of [3, 7]) state.insert('subscriptions', { clan_id, plan_id: 1, status: 'active' });
    for (const token of [first, other]) {
        state.insert('invitations', {
            email, token_hash: hashInviteToken(token), clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00',
        });
    }
    return state;
}

async function move(state, clan_id) {
    const before = revisions();
    const res = await call(state, updateTreePerson, 1, { params: { id: '112' }, body: { clan_id } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const after = revisions();
    for (const i of [0, 1]) assert.notEqual(after[i], before[i]);
    assert.deepEqual(state.all('SELECT clan_id FROM account_clans WHERE account_id = 12'), [{ clan_id }]);
}

function snapshot(state) {
    return {
        revisions: revisions(),
        account: state.all('SELECT * FROM accounts WHERE id = 12'),
        links: state.all('SELECT * FROM account_clans WHERE account_id = 12'),
        person: state.all('SELECT * FROM people WHERE id = 112'),
        invitations: state.all('SELECT * FROM invitations ORDER BY id'),
        providers: state.all('SELECT * FROM user_auth_providers'),
    };
}

test('đã kích hoạt rồi chuyển họ: mở link đã dùng và link trùng không phục hồi họ cũ', async t => {
    const state = fixture(t);
    const events = [];
    const accepted = await accept(state, first, events);
    assert.equal(accepted.statusCode, 200);
    assert.deepEqual(events.map(e => e.room), ['clan_3']);
    await move(state, 7);
    const saved = snapshot(state);
    assert.deepEqual(saved.invitations.map(i => i.status), ['accepted', 'revoked']);
    for (const token of [first, other]) {
        const checked = await call(state, verifyInvitation, null, { query: { token } });
        assert.equal(checked.statusCode, 409);
        assert.equal(checked.body.used, token === first);
        const retry = await accept(state, token, events);
        assert.equal(retry.statusCode, 409);
        assert.equal(retry.body.message, checked.body.message);
        assert.equal(retry.body.token, undefined);
        assert.deepEqual(snapshot(state), saved);
        assert.equal(events.length, 1);
    }
});

test('chuyển họ khi đang chờ: link chỉ kích hoạt một lần khi hồ sơ quay về đúng họ', async t => {
    const state = fixture(t);
    const events = [];
    await move(state, 7);
    const saved = snapshot(state);
    const refused = await accept(state, first, events);
    assert.equal(refused.statusCode, 409);
    assert.equal(refused.body.code, 'ACCOUNT_IN_OTHER_CLAN');
    const google = await handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });
    assert.equal(google.accountPending, true);
    assert.equal(google.token, undefined);
    assert.equal(google.treeClanId, undefined);
    assert.deepEqual(snapshot(state), saved);
    assert.deepEqual(events, []);

    await move(state, 3);
    const before = revisions();
    const retry = await accept(state, first, events);
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.body.user.id, 12);
    assert.equal(retry.body.user.status, 'active');
    assert.equal((await accept(state, first, events)).statusCode, 409);
    assert.deepEqual(events.map(e => e.room), ['clan_3']);
    assert.equal(events[0].data.previous_revision, before[0]);
    assert.equal(events[0].data.revision, getTreeRevision(3));
    assert.equal(getTreeRevision(7), before[1]);
    assert.deepEqual(snapshot(state).invitations.map(i => i.status), ['accepted', 'revoked']);
});
