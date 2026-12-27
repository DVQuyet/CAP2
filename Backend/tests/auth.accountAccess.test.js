process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const express = require('express');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { verifyToken, authenticateMediaToken, invalidateAccountCache, getAccountAccess } = require('../src/middleware/authMiddleware');
const { signMediaToken } = require('../src/config/jwt');
const { handleSocialLogin, buildOAuthRedirectUrl } = require('../src/modules/auth/socialAuth.service');
const auth = require('../src/modules/auth/auth.routes');

const account = { id: 82, role_id: 3, status: 'pending', email: 'an@example.org' };
const sign = (extra = {}) => jwt.sign({ id: account.id, ...extra }, process.env.JWT_SECRET);
const headers = token => ({ authorization: 'Bearer ' + token });
let server;
let url;
test.before(async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/auth', auth);
    server = await new Promise(resolve => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    url = 'http://127.0.0.1:' + server.address().port + '/api/auth';
});
test.after(() => new Promise(resolve => server.close(resolve)));
test.beforeEach(() => invalidateAccountCache());

function mockAccount(row, { linked = false, invited = false } = {}) {
    let membership;
    return createMockDb((sql, params) => {
        if (/FROM user_auth_providers/.test(sql) && linked) return [[{ user_id: row.id }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 3 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, account_limit: 10 }]];
        if (/^UPDATE invitations SET status = 'accepted'/.test(sql)) return [{ affectedRows: 1 }];
        if (/^SELECT id FROM invitations WHERE LOWER/.test(sql)) return [[]];
        if (/^UPDATE invitations SET status = CASE/.test(sql)) return [{ affectedRows: 0 }];
        if (/FROM invitations/.test(sql) && invited) return [[{ id: 12, clan_id: 3, role: 'member', generation: 4, expires_at: new Date(Date.now() + 3600_000) }]];
        if (/^INSERT INTO account_clans/.test(sql)) {
            membership = params.slice(0, 3);
            return [{ affectedRows: 1 }];
        }
        if (/^SELECT account_id FROM account_clans/.test(sql)) {
            assert.deepEqual(membership, [row.id, 3, null]);
            assert.deepEqual(params, [row.id, 3]);
            return [[{ account_id: row.id }]];
        }
        if (/^(UPDATE accounts SET password|INSERT INTO user_auth_providers)/.test(sql)) return [{ affectedRows: 1 }];
        if (/UPDATE accounts SET role_id/.test(sql)) row.status = 'active';
        if (/^SELECT .* FROM accounts/.test(sql)) return [[{ ...row }]];
        if (/^INSERT INTO clans/.test(sql)) return [{ insertId: 9 }];
        if (/FROM plans/.test(sql)) return [[{ id: 1 }]];
        if (/FROM people/.test(sql)) return [[{ id: 2, clan_id: null }]];
        return [[]];
    });
}

test('không thể chỉ định trưởng họ bằng ID từ route công khai', async () => {
    const mock = mockAccount({ ...account, person_id: 2 });
    const res = await fetch(url + '/register-clan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clan_name: 'Họ Trần', chief_account_id: account.id }),
    });
    assert.ok([401, 403, 404, 410].includes(res.status), 'HTTP ' + res.status);
    assert.equal(mock.find(/^(INSERT|UPDATE)/).length, 0);
    assert.ok(auth.stack.some(layer => layer.route?.path === '/register-clan-manager'));
});

test('pending chỉ đọc được /auth/me, không cấp media-token hoặc cho qua verifyToken', async () => {
    mockAccount(account);
    const token = sign({ status: 'active' });
    const me = await fetch(url + '/me', { headers: headers(token) });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.status, 'pending');
    const res = mockRes();
    let passed = false;
    await verifyToken({ headers: headers(token) }, res, () => { passed = true; });
    assert.equal(passed, false);
    assert.equal(res.statusCode, 403);
    assert.equal((await fetch(url + '/media-token', { headers: headers(token) })).status, 403);
});

test('pending không xem media hay mở socket, sau khi nhận lời mời dùng được ngay', async () => {
    const row = { ...account };
    mockAccount(row);
    assert.equal(await authenticateMediaToken({}, signMediaToken(row.id)), false);
    assert.equal((await getAccountAccess(row.id)).disabled, true);
    row.status = 'active';
    assert.equal((await getAccountAccess(row.id)).disabled, false);
});

for (const provider of ['google', 'facebook']) {
    test(provider + ' không cấp JWT cho pending, chuyển về trang chờ duyệt', async () => {
        const mock = mockAccount({ ...account }, { linked: provider === 'google' });
        const result = await handleSocialLogin({ provider, providerId: '123', email: account.email, emailVerified: true });
        assert.equal(result.token, undefined);
        assert.equal(result.accountPending, true);
        assert.equal(new URL(buildOAuthRedirectUrl(result)).pathname, '/waiting');
        assert.equal(mock.find(/^INSERT INTO user_auth_providers/).length, 0);
    });
}

test('OAuth giữ đăng nhập bình thường và không mở khóa tài khoản bị từ chối', async () => {
    for (const status of ['active', 'rejected']) {
        mockAccount({ ...account, status }, { linked: true });
        const result = await handleSocialLogin({ provider: 'google', providerId: '123', email: account.email, emailVerified: true });
        if (status === 'active') assert.equal(jwt.verify(result.token, process.env.JWT_SECRET).id, account.id);
        else assert.equal(result.code, 'ACCOUNT_BLOCKED');
    }
});

test('OAuth vẫn cấp JWT sau khi lời mời hợp lệ đã kích hoạt tài khoản', async () => {
    const mock = mockAccount({ ...account, profile_completed: 0 }, { invited: true });
    const result = await handleSocialLogin({ provider: 'google', providerId: '123', email: account.email, emailVerified: true });
    assert.equal(jwt.verify(result.token, process.env.JWT_SECRET).status, 'active');
    assert.equal(result.user.invite_generation, 4);
    assert.equal(mock.find(/^SELECT account_id FROM account_clans .*person_id IS NULL/).length, 1);
    assert.equal(mock.find(/UPDATE invitations SET status = 'accepted'/).length, 1);
    assert.equal(mock.find(/^INSERT INTO user_auth_providers/).length, 1);
});

test('/auth/me chỉ nhận Bearer và vẫn hỗ trợ token userId cũ có kiểm tra trạng thái', async () => {
    mockAccount(account);
    const token = jwt.sign({ userId: account.id }, process.env.JWT_SECRET);
    assert.equal((await fetch(url + '/me', { headers: headers(token) })).status, 200);
    const invalid = await fetch(url + '/me', { headers: { authorization: 'Basic ' + sign() } });
    assert.equal(invalid.status, 401);
    mockAccount({ ...account, status: 'rejected' });
    assert.equal((await fetch(url + '/me', { headers: headers(token) })).status, 403);
});

for (const [name, token] of [
    ['media', signMediaToken(account.id)],
    ['đã thu hồi', sign({ iat: Math.floor(Date.now() / 1000) - 100 })],
]) {
    test('/auth/me từ chối token ' + name, async () => {
        mockAccount({ ...account, status: 'active', password_changed_ts: Math.floor(Date.now() / 1000) });
        const res = await fetch(url + '/me', { headers: headers(token) });
        assert.equal(res.status, 401);
        assert.equal((await res.json()).user, undefined);
    });
}

test('tài khoản cũ có status trống vẫn dùng được; chờ duyệt nhận mã ACCOUNT_PENDING, bị từ chối nhận ACCOUNT_DISABLED', async () => {
    const check = async (status) => {
        const row = { ...account, status };
        mockAccount(row);
        invalidateAccountCache();
        const res = mockRes();
        let passed = false;
        await verifyToken({ headers: headers(sign({ status: 'active' })) }, res, () => { passed = true; });
        return { passed, code: res.body?.code || null, message: res.body?.message || '' };
    };
    assert.equal((await check(null)).passed, true);
    assert.equal((await check('active')).passed, true);
    const pending = await check('pending');
    assert.equal(pending.passed, false);
    assert.equal(pending.code, 'ACCOUNT_PENDING');
    assert.match(pending.message, /chờ/);
    assert.equal((await check('rejected')).code, 'ACCOUNT_DISABLED');
});
