// P2 (soát bảo mật 26/12): bảng accounts không có cờ "email đã xác minh", nên lần đầu gắn Google/Facebook vào một
// tài khoản tìm theo email đều coi mật khẩu cũ là không tin được: vô hiệu mật khẩu, thu hồi token cũ rồi mới gắn.
// Chỉ gắn theo email khi nhà cung cấp báo email đã xác minh.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const { handleSocialLogin, isProviderEmailVerified } = require('../src/modules/auth/socialAuth.service');
const { getAccountAccess, isTokenRevoked, invalidateAccountCache } = require('../src/middleware/authMiddleware');

const SQUATTER_PASSWORD = 'Ke-Dang-Ky-Truoc-2026';
const EMAIL = 'tk12@example.test';

function seed() {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec(`CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
        avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id))`);
    state.sqlite.prepare('UPDATE accounts SET password = ? WHERE id = 12').run(bcrypt.hashSync(SQUATTER_PASSWORD, 4));
    invalidateAccountCache();
    return state;
}
const row = (state) => state.all('SELECT password, password_changed_at FROM accounts WHERE id = 12')[0];
const links = (state) => state.all('SELECT user_id, provider, provider_id FROM user_auth_providers');
const google = (extra = {}) => handleSocialLogin({ provider: 'google', providerId: 'g-1', email: EMAIL, emailVerified: true, ...extra });
const passwordWorks = (state) => bcrypt.compare(SQUATTER_PASSWORD, row(state).password);

test('Google (email đã xác minh) gắn lần đầu: mật khẩu cũ bị vô hiệu, token cũ bị thu hồi, token mới dùng được', async () => {
    const state = seed();
    const oldToken = { id: 12, iat: Math.floor(Date.now() / 1000) - 3600 };
    assert.equal(isTokenRevoked(await getAccountAccess(12), oldToken), false);

    const result = await google();
    assert.ok(result.token, JSON.stringify(result));
    assert.equal(result.user.id, 12);
    assert.equal(await passwordWorks(state), false, 'người đăng ký trước không còn đăng nhập được bằng mật khẩu cũ');
    assert.match(row(state).password, /^\$2[aby]\$/, 'vẫn là mã băm bcrypt: đăng nhập so như thường và luôn trượt');
    assert.ok(row(state).password_changed_at);
    assert.deepEqual(links(state), [{ user_id: 12, provider: 'google', provider_id: 'g-1' }]);

    const access = await getAccountAccess(12);
    assert.equal(isTokenRevoked(access, oldToken), true, 'token cấp trước lúc gắn bị thu hồi');
    assert.equal(isTokenRevoked(access, jwt.decode(result.token)), false, 'token vừa cấp còn dùng được');
    const [notice] = state.all('SELECT receiver_account_id, message FROM notifications');
    assert.equal(notice.receiver_account_id, 12);
    assert.match(notice.message, /Quên mật khẩu/);
});

test('đã gắn rồi thì các lần đăng nhập sau không đụng mật khẩu và mốc thu hồi', async () => {
    const state = seed();
    await google();
    const mine = bcrypt.hashSync('Mat-Khau-Chu-That-2026', 4);
    state.sqlite.prepare("UPDATE accounts SET password = ?, password_changed_at = '2026-01-01 00:00:00' WHERE id = 12").run(mine);
    const again = await google({ emailVerified: false, email: 'khac@example.test' });
    assert.equal(again.user.id, 12, 'đã gắn thì nhận theo mã nhà cung cấp, không cần tin email');
    assert.deepEqual(row(state), { password: mine, password_changed_at: '2026-01-01 00:00:00' });
    assert.equal(state.all('SELECT id FROM notifications').length, 1);
});

test('Google báo email chưa xác minh: không gắn, không đụng mật khẩu', async () => {
    const state = seed();
    for (const emailVerified of [false, undefined, 'true']) {
        const result = await google({ emailVerified });
        assert.equal(result.token, undefined);
        assert.equal(result.code, 'SOCIAL_EMAIL_UNVERIFIED');
    }
    assert.equal(await passwordWorks(state), true);
    assert.equal(row(state).password_changed_at, null);
    assert.deepEqual(links(state), []);
});

test('Facebook không báo được email đã xác minh: không tự gắn vào tài khoản có sẵn theo email', async () => {
    const state = seed();
    const profile = { emails: [{ value: EMAIL }], _json: { email: EMAIL } };
    const result = await handleSocialLogin({
        provider: 'facebook', providerId: 'f-1', email: EMAIL, emailVerified: isProviderEmailVerified('facebook', profile),
    });
    assert.equal(result.code, 'SOCIAL_EMAIL_UNVERIFIED');
    assert.equal(result.accountDisabled, true, 'đi theo nhánh báo lỗi sẵn có của callback');
    assert.equal(await passwordWorks(state), true);
    assert.deepEqual(links(state), []);

    state.insert('user_auth_providers', { user_id: 12, provider: 'facebook', provider_id: 'f-1', provider_email: EMAIL });
    const linked = await handleSocialLogin({ provider: 'facebook', providerId: 'f-1', email: EMAIL, emailVerified: false });
    assert.equal(linked.user.id, 12, 'liên kết Facebook có từ trước vẫn đăng nhập được');
    assert.equal(await passwordWorks(state), true);
});

test('email chưa có tài khoản: vẫn sang bước đăng ký như cũ', async () => {
    const state = seed();
    for (const provider of ['google', 'facebook']) {
        const result = await handleSocialLogin({ provider, providerId: 'x-9', email: 'moi@example.test', emailVerified: provider === 'google' });
        assert.equal(result.requiresRegistration, true, provider);
    }
    assert.deepEqual(links(state), []);
});

test('tài khoản chờ duyệt hoặc bị khóa: không gắn nên cũng không đặt lại mật khẩu', async () => {
    const state = seed();
    state.sqlite.exec("UPDATE accounts SET status = 'pending' WHERE id = 12");
    assert.equal((await google()).accountPending, true);
    assert.equal(await passwordWorks(state), true);
    assert.deepEqual(links(state), []);
});

test('isProviderEmailVerified: chỉ Google với cờ email_verified đúng kiểu boolean mới được tin', () => {
    assert.equal(isProviderEmailVerified('google', { emails: [{ value: EMAIL, verified: true }] }), true);
    assert.equal(isProviderEmailVerified('google', { emails: [{ value: EMAIL, verified: false }] }), false);
    assert.equal(isProviderEmailVerified('google', { emails: [{ value: EMAIL, verified: 'true' }] }), false);
    assert.equal(isProviderEmailVerified('google', { emails: [{ value: EMAIL }], _json: { email_verified: true } }), false, 'chỉ tin cờ đi kèm đúng email đang dùng');
    assert.equal(isProviderEmailVerified('google', {}), false);
    assert.equal(isProviderEmailVerified('facebook', { emails: [{ value: EMAIL, verified: true }] }), false);
});
