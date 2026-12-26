process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');

const email = 'moi@example.test';
const pending = { email, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' };

test('Google bỏ qua lời mời đã có ngày nhận dù trạng thái cũ vẫn là pending', async t => {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.sqlite.exec(`CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
        avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id))`);
    state.insert('invitations', pending, { ...pending, clan_id: 7, accepted_at: '2020-01-01 00:00:00' });
    const result = await handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });
    assert.equal(result.requiresRegistration, true);
    assert.equal(result.invite.clan_id, 3);
});
