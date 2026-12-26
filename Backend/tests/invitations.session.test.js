// Nhận lời mời đổi trạng thái và mật khẩu của tài khoản có sẵn: phiên cũ hết hiệu lực, phiên mới dùng được ngay.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const invitation = require('../src/modules/invitations/invitation.controller');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');
const { getAccountAccess, invalidateAccountCache, isTokenRevoked } = require('../src/middleware/authMiddleware');

const TOKEN = 'm'.repeat(40);
const PASSWORD = 'Matkhau4789!';

// Tài khoản 12 của họ 3 đã bị từ chối, được mời lại vào đúng họ 3. Trạng thái "bị từ chối" đang nằm trong bộ nhớ đệm.
async function rejectedThenInvited() {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec("UPDATE accounts SET status = 'rejected' WHERE id = 12");
    state.insert('invitations', {
        email: 'tk12@example.test', token_hash: hashInviteToken(TOKEN), clan_id: 3, role: 'member', status: 'pending',
        expires_at: '2099-01-01 00:00:00',
    });
    state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' });
    invalidateAccountCache();
    assert.equal((await getAccountAccess(12)).disabled, true);
    return state;
}

test('nhận lời mời: token mới dùng được ngay, token cũ bị thu hồi', async () => {
    const state = await rejectedThenInvited();
    const res = await call(state, invitation.acceptInvitation, 12, { body: { token: TOKEN, password: PASSWORD, confirm_password: PASSWORD } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const access = await getAccountAccess(12);
    assert.equal(access.disabled, false, 'trạng thái cũ còn trong bộ nhớ đệm');
    assert.equal(isTokenRevoked(access, jwt.decode(res.body.token)), false);
    assert.equal(isTokenRevoked(access, { iat: Math.floor(Date.now() / 1000) - 60 }), true, 'token cấp trước khi đặt mật khẩu mới');
});

test('đăng nhập Google nhận lời mời: token mới dùng được ngay', async () => {
    const state = await rejectedThenInvited();
    state.sqlite.exec(`CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
        avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id))`);
    const result = await handleSocialLogin({ provider: 'google', providerId: '123', email: 'tk12@example.test', emailVerified: true });
    assert.ok(result.token);
    assert.equal((await getAccountAccess(12)).disabled, false);
});

test('đăng nhập Google khi tài khoản đã là quản lý mà còn lời mời thành viên: giữ nguyên vai trò, không dùng lời mời', async () => {
    const state = await rejectedThenInvited();
    state.sqlite.exec(`CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT,
        avatar_url TEXT, updated_at TEXT, UNIQUE (provider, provider_id));
        UPDATE accounts SET status = 'active', role_id = 2, profile_completed = 1 WHERE id = 12`);
    const result = await handleSocialLogin({ provider: 'google', providerId: '123', email: 'tk12@example.test', emailVerified: true });
    assert.ok(result.token);
    assert.equal(jwt.decode(result.token).role_id, 2);
    assert.deepEqual(state.all('SELECT role_id FROM accounts WHERE id = 12'), [{ role_id: 2 }]);
    assert.deepEqual(state.all('SELECT status FROM invitations'), [{ status: 'pending' }]);
});
