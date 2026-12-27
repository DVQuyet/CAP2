process.env.JWT_SECRET ||= 'test-secret';
process.env.GOOGLE_CLIENT_ID = 'test';
process.env.GOOGLE_CLIENT_SECRET = 'test';
const assert = require('node:assert/strict');
const passport = require('passport');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');
const routes = require('../src/modules/auth/auth.routes');

const email = 'tk12@example.test';
const token = 'a'.repeat(40);
const password = 'Matkhau4789!';
const body = { token, password, confirm_password: password };
const social = () => handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });

function fixture(t) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.sqlite.exec(`
        UPDATE accounts SET status = 'rejected' WHERE id = 12;
        CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
            avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id));
    `);
    state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' });
    state.insert('invitations', {
        email, token_hash: hashInviteToken(token), clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00',
    });
    return state;
}

function assertActivation(state, before, events) {
    assert.deepEqual(state.all('SELECT status FROM accounts WHERE id = 12'), [{ status: 'active' }]);
    assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'accepted' }]);
    assertTreeActivation(before, events);
}

function assertTreeActivation(before, events) {
    assert.notEqual(getTreeRevision(3), before[3]);
    assert.equal(getTreeRevision(7), before[7]);
    assert.equal(events.length, 1);
    const [{ room, event, data }] = events;
    assert.equal(room, 'clan_3');
    assert.equal(event, 'tree_updated');
    assert.equal(data.action, 'person_updated');
    assert.equal(data.previous_revision, before[3]);
    assert.equal(data.revision, getTreeRevision(3));
}

const snapshot = () => ({ 3: getTreeRevision(3), 7: getTreeRevision(7) });

// Chỉ giả bước Passport gọi nhà cung cấp. Chạy callback thật sau khi dịch vụ đã commit.
async function callback(t, events) {
    const result = await social();
    assert.ok(result.token);
    const route = routes.stack.find(layer => layer.route?.path === '/google/callback').route;
    const io = { to: room => ({ emit: (event, data) => events.push({ room, event, data }) }) };
    const auth = t.mock.method(passport, 'authenticate', (_provider, _opts, done) => () => done(null, result));
    try {
        const redirect = await route.stack[0].handle({ app: { locals: { io } } }, { redirect: url => url });
        assert.ok(new URL(redirect).searchParams.has('code'));
    } finally {
        auth.mock.restore();
    }
}

module.exports = { email, token, password, body, social, fixture, assertActivation, assertTreeActivation, snapshot, callback };
