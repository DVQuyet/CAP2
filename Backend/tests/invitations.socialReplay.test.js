process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { handleSocialLogin, verifySocialRegistrationToken } = require('../src/modules/auth/socialAuth.service');

const { getSocialRegistrationProfile } = require('../src/modules/auth/auth.controller');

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

const register = () => handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: true });
const profile = (state, token) => call(state, getSocialRegistrationProfile, null, { query: { token } });

for (const [reason, change] of [
    ['đổi địa chỉ nhận', "email = 'khac@example.test'"],
    ['thu hồi rồi mời lại', "status = 'revoked'"],
    ['đã nhận dù trạng thái cũ còn pending', 'accepted_at = CURRENT_TIMESTAMP'],
    ['hết hạn', "expires_at = '2020-01-01 00:00:00'"],
]) {
    test(`mở lại trang đăng ký Google sau khi ${reason} không gợi ý từ link cũ hoặc lấy nhầm link mới`, async t => {
        const state = fixture(t);
        state.insert('invitations', { ...pending, email: ' MOI@example.test ', generation: 2 });
        const first = await register();
        const initial = await profile(state, first.socialRegistrationToken);
        assert.deepEqual(initial.body.profile.invite, first.invite);
        assert.equal(initial.body.profile.clan_id, 3);
        state.sqlite.exec(`UPDATE invitations SET ${change}`);
        state.insert('invitations', { ...pending, generation: 5 });
        const old = await profile(state, first.socialRegistrationToken);
        assert.equal(old.statusCode, 200);
        assert.equal(old.body.profile.email, email);
        assert.equal(old.body.profile.invite, null);
        assert.equal(old.body.profile.clan_id, null);
        const fresh = await profile(state, (await register()).socialRegistrationToken);
        assert.equal(fresh.body.profile.invite.generation, 5);
        assert.equal(fresh.body.profile.clan_id, 3);
        assert.deepEqual(state.all('SELECT status FROM invitations WHERE id = 2'), [{ status: 'pending' }]);
    });
}

test('phiên cũ thiếu ID lời mời vẫn điền email nhưng không đoán họ theo email', async t => {
    const state = fixture(t);
    state.insert('invitations', pending);
    const { socialRegistration } = require('../src/modules/auth/socialAuth.session');
    const legacy = socialRegistration({ provider: 'google', providerId: '123', email }, pending);
    const res = await profile(state, legacy.socialRegistrationToken);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.profile.email, email);
    assert.equal(res.body.profile.invite, null);
    assert.equal(res.body.profile.clan_id, null);
});

test('lỗi đọc gợi ý không báo nhầm phiên Google đã hết hạn, phiên sai vẫn bị từ chối', async t => {
    const state = fixture(t);
    state.insert('invitations', pending);
    const first = await register();
    t.mock.method(console, 'error', () => {});
    state.fail = /^SELECT .* FROM invitations/;
    const res = await profile(state, first.socialRegistrationToken);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.profile.email, email);
    assert.equal(res.body.profile.invite, null);
    assert.equal(res.body.profile.clan_id, null);
    const invalid = await profile(state, 'invalid');
    assert.equal(invalid.statusCode, 400);
    assert.match(invalid.body.message, /không hợp lệ hoặc đã hết hạn/);
});

for (const verified of [true, false]) {
    test(`Google (xác minh: ${verified}) thấy tài khoản vừa nhận lời mời trong lúc chờ khóa`, async t => {
        const state = fixture(t);
        state.insert('invitations', pending);
        // Mô phỏng lượt nhận bằng mật khẩu hoàn tất lúc đọc mã, sau lần tra nhà cung cấp.
        state.before = sql => {
            if (!/^SELECT .* FROM invitations/.test(sql)) return;
            state.before = null;
            state.insert('accounts', { id: 88, email, status: 'active', profile_completed: 0 });
            state.sqlite.exec("UPDATE invitations SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP");
        };
        const result = await handleSocialLogin({ provider: 'google', providerId: '123', email, emailVerified: verified });
        assert.equal(result.requiresRegistration, undefined);
        assert.equal(result.socialRegistrationToken, undefined);
        assert.equal(result.treeClanId, undefined);
        if (verified) {
            assert.equal(result.user.id, 88);
            assert.equal(result.user.profile_completed, 0);
            assert.equal((await register()).user.id, 88);
        } else {
            assert.equal(result.code, 'SOCIAL_EMAIL_UNVERIFIED');
            assert.equal(result.token, undefined);
        }
        assert.deepEqual(state.all('SELECT user_id FROM user_auth_providers'), verified ? [{ user_id: 88 }] : []);
        assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'accepted' }]);
    });
}

test('Google chưa có tài khoản: tra lại gợi ý nếu mã mới hết hạn lúc chờ đọc tài khoản', async t => {
    const state = fixture(t);
    const deadline = new Date('2030-01-01T12:00:00').getTime();
    t.mock.timers.enable({ apis: ['Date'], now: deadline - 1000 });
    state.insert('invitations', { ...pending, generation: 2 },
        { ...pending, generation: 4, expires_at: '2030-01-01 12:00:00' });
    state.before = sql => {
        if (/^SELECT .* FROM accounts WHERE LOWER/.test(sql)) t.mock.timers.setTime(deadline);
    };
    const result = await register();
    assert.equal(Date.now(), deadline);
    assert.equal(result.requiresRegistration, true);
    assert.equal(result.invite.generation, 2);
    assert.equal(verifySocialRegistrationToken(result.socialRegistrationToken).invite.generation, 2);
    assert.deepEqual(state.all('SELECT id FROM invitations WHERE accepted_at IS NOT NULL'), []);
});
