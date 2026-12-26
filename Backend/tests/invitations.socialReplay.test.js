process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const { handleSocialLogin, verifySocialRegistrationToken } = require('../src/modules/auth/socialAuth.service');

const email = 'moi@example.test';
const pending = { email, clan_id: 3, status: 'pending', expires_at: '2099-01-01 00:00:00' };

function fixture(t) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.sqlite.exec(`CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
        avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id))`);
    return state;
}

test('Google bỏ qua lời mời đã có ngày nhận dù trạng thái cũ vẫn là pending', async t => {
    const state = fixture(t);
    state.insert('invitations', pending, { ...pending, clan_id: 7, accepted_at: '2020-01-01 00:00:00' });
    const result = await handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });
    assert.equal(result.requiresRegistration, true);
    assert.equal(result.invite.clan_id, 3);
    assert.deepEqual(verifySocialRegistrationToken(result.socialRegistrationToken).invite, result.invite);
});

test('Google không đưa lời mời hết hạn khi chờ khóa vào phiên đăng ký mới', async t => {
    const state = fixture(t);
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.insert('invitations', { ...pending, expires_at: '2030-01-01 12:00:00' });
    state.before = sql => {
        if (/^SELECT .* FROM invitations/.test(sql)) t.mock.timers.setTime(deadline);
    };
    const result = await handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });
    assert.equal(Date.now(), deadline);
    assert.equal(result.requiresRegistration, true);
    assert.equal(result.invite, null);
    assert.equal(verifySocialRegistrationToken(result.socialRegistrationToken).invite, null);
    assert.deepEqual(state.all('SELECT accepted_at FROM invitations'), [{ accepted_at: null }]);
});

test('đăng ký Google chỉ gợi ý link còn hạn khi link mới hết hạn lúc lấy khóa và link khác bị thu hồi', async t => {
    const state = fixture(t);
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.insert('invitations', { ...pending, generation: 2 },
        { ...pending, status: 'revoked', generation: 3 },
        { ...pending, generation: 4, expires_at: '2030-01-01 12:00:00' });
    state.before = sql => {
        if (/^SELECT .* FROM invitations/.test(sql)) t.mock.timers.setTime(deadline);
    };
    const result = await handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });
    assert.equal(result.requiresRegistration, true);
    assert.equal(result.invite.generation, 2);
    assert.deepEqual(verifySocialRegistrationToken(result.socialRegistrationToken).invite, result.invite);
    assert.deepEqual(state.all('SELECT id FROM invitations WHERE accepted_at IS NOT NULL'), []);
});
