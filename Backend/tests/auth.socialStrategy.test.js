// Nối dây ở auth.routes: cờ email đã xác minh của nhà cung cấp phải đi tới bước tìm tài khoản theo email.
// Gọi thẳng hàm verify của strategy với hồ sơ giả; không có lượt gọi mạng nào tới Google/Facebook.
process.env.JWT_SECRET ||= 'test-secret';
Object.assign(process.env, { GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test', FACEBOOK_APP_ID: 'test', FACEBOOK_APP_SECRET: 'test' });
const test = require('node:test');
const assert = require('node:assert/strict');
const passport = require('passport');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
require('../src/modules/auth/auth.routes');

const EMAIL = 'tk12@example.test';
function seed() {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec(`CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
        avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id))`);
    return state;
}
const verify = (provider, profile) => new Promise((resolve, reject) => {
    passport._strategy(provider)._verify('access', 'refresh', profile, (error, result) => (error ? reject(error) : resolve(result)));
});
const linked = (state) => state.all('SELECT provider FROM user_auth_providers').map((row) => row.provider);

test('Google: email_verified = true thì gắn, false hoặc thiếu thì từ chối', async () => {
    const state = seed();
    for (const verified of [false, undefined]) {
        const result = await verify('google', { id: 'g-1', displayName: 'A', emails: [{ value: EMAIL, verified }] });
        assert.equal(result.code, 'SOCIAL_EMAIL_UNVERIFIED');
    }
    assert.deepEqual(linked(state), []);
    const ok = await verify('google', { id: 'g-1', displayName: 'A', emails: [{ value: EMAIL, verified: true }] });
    assert.ok(ok.token);
    assert.equal(ok.passwordVoided, true);
    assert.deepEqual(linked(state), ['google']);
});

test('Facebook: không gắn vào tài khoản có sẵn theo email, kể cả khi hồ sơ tự nhận đã xác minh', async () => {
    const state = seed();
    const result = await verify('facebook', { id: 'f-1', displayName: 'A', emails: [{ value: EMAIL, verified: true }] });
    assert.equal(result.code, 'SOCIAL_EMAIL_UNVERIFIED');
    assert.deepEqual(linked(state), []);
});
