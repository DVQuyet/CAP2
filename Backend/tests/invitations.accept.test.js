// Nhận lời mời với email đã có tài khoản: không được vượt bước duyệt của dòng họ khác.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const invitation = require('../src/modules/invitations/invitation.controller');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');

const EMAIL = 'an@example.org';

function fixture({ account, personClan = null, usage = {} } = {}) {
    const row = account && { id: 82, email: EMAIL, role_id: 3, status: 'pending', person_id: 11, profile_completed: 1, ...account };
    return createMockDb((sql) => {
        if (/FROM invitations/.test(sql)) {
            return [[{ id: 12, email: EMAIL, clan_id: 3, role: 'member', generation: 4, status: 'pending', expires_at: new Date(Date.now() + 3600e3) }]];
        }
        if (/^SELECT clan_id FROM people/.test(sql)) return [[{ clan_id: personClan }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 3 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', plan_name: 'Thử', person_limit: 20, account_limit: 10 }]];
        if (/AS current_people/.test(sql)) return [[{ current_people: usage.people || 0 }]];
        if (/AS current_accounts/.test(sql)) return [[{ current_accounts: usage.accounts || 0 }]];
        if (/^UPDATE accounts SET/.test(sql) && row) row.status = 'active';
        if (/^SELECT .* FROM accounts/.test(sql)) return [row ? [{ ...row }] : []];
        if (/^INSERT/.test(sql)) return [{ insertId: 90 }];
        return [[]];
    });
}

async function accept() {
    const res = mockRes();
    const body = { token: 'x'.repeat(40), password: 'Matkhau4789!', confirm_password: 'Matkhau4789!' };
    await invitation.acceptInvitation({ body }, res);
    return res;
}
const social = () => handleSocialLogin({ provider: 'google', providerId: '123', email: EMAIL });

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
