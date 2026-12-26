// Tài khoản bị từ chối không vào được trang thông báo: lý do phải có ngay ở câu trả lời đăng nhập, chỉ khi mật khẩu đúng.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const auth = require('../src/modules/auth/auth.controller');
const moderation = require('../src/modules/manager/moderation.controller');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');

const PASSWORD = 'Dung#Mat-Khau-2026';
const hash = bcrypt.hashSync(PASSWORD, 4);

async function rejected(body) {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.prepare("UPDATE accounts SET status = 'pending', password = ? WHERE id = 12").run(hash);
    assert.equal((await call(state, moderation.rejectUser, 20, { params: { id: '12' }, body })).statusCode, 200);
    return state;
}
const login = (state, password) => call(state, auth.login, 12, { body: { email: 'tk12@example.test', password } });

test('mật khẩu đúng: trả lý do từ chối quản lý đã ghi', async () => {
    const state = await rejected({ reason: 'Chưa rõ thuộc chi nào.' });
    const res = await login(state, PASSWORD);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.rejection_reason, 'Chưa rõ thuộc chi nào.');
    assert.match(res.body.message, /Lý do: Chưa rõ thuộc chi nào\. /);
});

test('mật khẩu sai: trả lời như mọi email khác', async () => {
    const res = await login(await rejected({ reason: 'Chưa rõ thuộc chi nào.' }), 'SaiMatKhau1');
    assert.equal(res.statusCode, 401);
    assert.deepEqual(Object.keys(res.body).sort(), ['message', 'success']);
});

test('quản lý không ghi lý do: giữ câu chung', async () => {
    const res = await login(await rejected({}), PASSWORD);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.rejection_reason, undefined);
    assert.doesNotMatch(res.body.message, /Lý do/);
});

test('đăng nhập Google vào tài khoản bị từ chối cũng nêu lý do', async () => {
    const state = await rejected({ reason: 'Trùng hồ sơ' });
    state.sqlite.exec('CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT, avatar_url TEXT, updated_at TEXT)');
    const result = await handleSocialLogin({ provider: 'google', providerId: '9', email: 'tk12@example.test', emailVerified: true });
    assert.equal(result.accountDisabled, true);
    assert.match(result.message, /Lý do: Trùng hồ sơ\./);
});
