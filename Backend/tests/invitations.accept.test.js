// Nhận lời mời với email đã có tài khoản: không được vượt bước duyệt của dòng họ khác.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const invitation = require('../src/modules/invitations/invitation.controller');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');

const EMAIL = 'an@example.org';

function fixture({ account, personClan = null, movingTo = personClan, usage = {} } = {}) {
    const row = account && { id: 82, email: EMAIL, role_id: 3, status: 'pending', person_id: 11, profile_completed: 1, ...account };
    return createMockDb((sql) => {
        if (/^UPDATE invitations SET status = 'accepted'/.test(sql)) return [{ affectedRows: 1 }];
        if (/^SELECT id FROM invitations WHERE LOWER/.test(sql)) return [[]];
        if (/^UPDATE invitations SET status = CASE/.test(sql)) return [{ affectedRows: 0 }];
        if (/FROM invitations/.test(sql)) {
            return [[{ id: 12, email: EMAIL, clan_id: 3, role: 'member', generation: 4, status: 'pending', expires_at: new Date(Date.now() + 3600e3) }]];
        }
        if (/^SELECT account_id FROM account_clans/.test(sql)) return [[{ account_id: row.id }]];
        if (/^SELECT clan_id FROM people/.test(sql)) {
            // READ COMMITTED: đọc thường thấy họ cũ, đọc có khóa chờ giao dịch chuyển họ hoàn tất.
            return [[{ clan_id: /FOR UPDATE/.test(sql) ? movingTo : personClan }]];
        }
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 3 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', plan_name: 'Thử', person_limit: 20, account_limit: 10 }]];
        if (/AS current_people/.test(sql)) return [[{ current_people: usage.people || 0 }]];
        if (/AS current_accounts/.test(sql)) return [[{ current_accounts: usage.accounts || 0 }]];
        if (/^UPDATE accounts SET password/.test(sql)) return [{ affectedRows: row ? 1 : 0 }];
        if (/^UPDATE accounts SET/.test(sql) && row) row.status = 'active';
        if (/^SELECT .* FROM accounts/.test(sql)) return [row ? [{ ...row }] : []];
        if (/^INSERT/.test(sql)) return [{ insertId: 90, affectedRows: 1 }];
        return [[]];
    });
}

async function accept() {
    const res = mockRes();
    const body = { token: 'x'.repeat(40), password: 'Matkhau4789!', confirm_password: 'Matkhau4789!' };
    await invitation.acceptInvitation({ body }, res);
    return res;
}
const social = () => handleSocialLogin({ provider: 'google', providerId: '123', email: EMAIL, emailVerified: true });

for (const status of ['pending', 'rejected']) {
    test(`lời mời của họ khác không mở khóa tài khoản ${status}`, async () => {
        const mock = fixture({ account: { status }, personClan: 7 });
        const res = await accept();
        assert.equal(res.statusCode, 409, JSON.stringify(res.body));
        assert.equal(res.body.code, 'ACCOUNT_IN_OTHER_CLAN');
        assert.equal(mock.find(/^UPDATE (accounts|invitations SET status = 'accepted')/).length, 0);
        assert.equal(mock.find(/^COMMIT$/).length, 0);

        const viaSocial = fixture({ account: { status }, personClan: 7 });
        const result = await social();
        assert.equal(result.token, undefined);
        assert.ok(result.accountPending || result.accountDisabled);
        assert.equal(viaSocial.find(/^UPDATE (accounts|invitations SET status = 'accepted')/).length, 0);
    });
}

test('lời mời của đúng dòng họ vẫn kích hoạt được tài khoản đang chờ', async () => {
    fixture({ account: {}, personClan: 3 });
    assert.equal((await accept()).statusCode, 200);
    fixture({ account: {}, personClan: 3 });
    assert.ok((await social()).token);
});

for (const method of ['password', 'google']) {
    test(`chuyển họ đang ghi khi nhận lời mời qua ${method}: chờ hồ sơ và đối chiếu họ mới`, async () => {
        const mock = fixture({ account: {}, personClan: 3, movingTo: 7 });
        if (method === 'password') {
            const res = await accept();
            assert.equal(res.statusCode, 409);
            assert.equal(res.body.code, 'ACCOUNT_IN_OTHER_CLAN');
        } else {
            const result = await social();
            assert.equal(result.accountPending, true);
            assert.equal(result.token, undefined);
            assert.equal(result.treeClanId, undefined);
        }
        assert.equal(mock.find(/^(UPDATE accounts|INSERT INTO (account_clans|user_auth_providers)|UPDATE invitations SET status = 'accepted')/).length, 0);
    });
}

const me = require('../src/modules/me/me.controller');

async function completeProfile() {
    const res = mockRes();
    await me.updateMyProfile({ user: { id: 82, role_id: 3, invite_clan_id: 3 }, body: { full_name: 'Đinh An', gender: '1' } }, res);
    return res;
}

for (const [name, options, usage, code] of [
    ['kích hoạt tài khoản đang chờ khi hết chỗ tài khoản', { account: {}, personClan: 3 }, { accounts: 10 }, 'ACCOUNT_LIMIT_REACHED'],
    ['tạo tài khoản mới khi hết chỗ người', {}, { people: 20 }, 'PERSON_LIMIT_REACHED'],
    ['tạo tài khoản mới khi hết chỗ tài khoản', {}, { accounts: 10 }, 'ACCOUNT_LIMIT_REACHED'],
]) {
    test(`lời mời không vượt giới hạn gói: ${name}`, async () => {
        const mock = fixture({ ...options, usage });
        const res = await accept();
        assert.equal(res.statusCode, 403, JSON.stringify(res.body));
        assert.equal(res.body.code, code);
        assert.equal(res.body.billing, undefined, 'người được mời không cần biết chi tiết gói');
        assert.equal(mock.find(/^(UPDATE accounts|INSERT INTO accounts|COMMIT)/).length, 0);
    });
}

test('đăng nhập Google khi gói hết chỗ: tài khoản vẫn chờ duyệt, lời mời chưa bị dùng', async () => {
    const mock = fixture({ account: {}, personClan: 3, usage: { accounts: 10 } });
    assert.equal((await social()).accountPending, true);
    assert.equal(mock.find(/^UPDATE invitations SET status = 'accepted'/).length, 0);
});

test('hoàn thiện hồ sơ tạo người mới: đếm giới hạn sau khi khóa dòng họ, hết chỗ thì 403', async () => {
    const newcomer = { account: { status: 'active', person_id: null, profile_completed: 0 } };
    const full = fixture({ ...newcomer, usage: { people: 20 } });
    const refused = await completeProfile();
    assert.equal(refused.statusCode, 403, JSON.stringify(refused.body));
    assert.equal(full.find(/^INSERT INTO people/).length, 0);

    const mock = fixture(newcomer);
    assert.equal((await completeProfile()).statusCode, 200);
    const at = (re) => mock.calls.findIndex((call) => re.test(call.sql));
    assert.ok(at(/^BEGIN$/) < at(/FROM clans WHERE id = \? .*FOR UPDATE/));
    assert.ok(at(/FROM clans WHERE id = \? .*FOR UPDATE/) < at(/AS current_people/));
    assert.ok(at(/AS current_people/) < at(/^INSERT INTO people/));
});
