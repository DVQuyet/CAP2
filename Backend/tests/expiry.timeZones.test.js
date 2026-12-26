// Hạn dùng (khóa sửa cây, lời mời) do Node ghi: máy chủ và DB khác múi giờ thì hạn vẫn đúng, không sớm không muộn vài giờ.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const manager = require('../src/modules/manager/member.controller');
const invitation = require('../src/modules/invitations/invitation.controller');
const { handleSocialLogin } = require('../src/modules/auth/socialAuth.service');
const { getTreeEditSessionForAccount } = require('../src/shared/utils/treeEditPermissions');
const mail = require('../src/shared/utils/email');

const HOUR = 3600 * 1000;
const START = new Date(2026, 11, 26, 9, 0, 0).getTime();

// offset: giờ của NOW() phía DB so với giờ địa phương của Node.
function setup(t, offset) {
    t.mock.timers.enable({ apis: ['Date'], now: START });
    const nodeOffset = -new Date(START).getTimezoneOffset() / 60;
    const state = seedTwoClans(createSqliteDb({ dbOffsetHours: nodeOffset + offset }));
    state.sqlite.exec(`CREATE TABLE member_tree_edit_keys (id INTEGER PRIMARY KEY, member_account_id INT, member_person_id INT, clan_id INT,
        raw_key TEXT, key_hash TEXT, expires_at TEXT, created_by_account_id INT, created_at TEXT DEFAULT (NOW()))`);
    return state;
}

for (const offset of [-7, 0, 7]) {
    test(`khóa sửa cây, DB lệch ${offset} giờ: có hiệu lực đúng một giờ`, async (t) => {
        const state = setup(t, offset);
        const issued = await call(state, manager.createTemporaryTreeEditKey, 20, { body: { member_account_ids: [12] } });
        assert.equal(issued.statusCode, 200, JSON.stringify(issued.body));
        const active = async () => (await call(state, manager.getActiveTreeEditKeys, 20)).body.keys.length;
        assert.equal(await active(), 1);
        const session = await getTreeEditSessionForAccount(12, issued.body.key);
        assert.ok(session && Math.abs(session.expiresInMs - HOUR) < 2000, `còn ${session?.expiresInMs} ms`);

        t.mock.timers.setTime(START + HOUR + 60000);
        assert.equal(await active(), 0, 'khóa hết hạn không còn trong danh sách');
        assert.equal(await getTreeEditSessionForAccount(12, issued.body.key), null);
    });

    test(`lời mời, DB lệch ${offset} giờ: còn hạn thì giữ chờ, quá hạn thì hết hiệu lực`, async (t) => {
        const state = setup(t, offset);
        state.sqlite.exec('CREATE TABLE user_auth_providers (user_id INT, provider TEXT, provider_id TEXT, provider_email TEXT)');
        t.mock.method(mail, 'isSmtpConfigured', () => false);
        const res = await call(state, invitation.createInvitation, 20, { body: { email: 'moi@example.test', generation: 2 } });
        assert.equal(res.statusCode, 201, JSON.stringify(res.body));
        const status = async () => (await call(state, invitation.listInvitations, 20)).body.invitations[0].status;
        const invited = async () => Boolean((await handleSocialLogin({ provider: 'google', providerId: '1', email: 'moi@example.test' })).invite);

        t.mock.timers.setTime(START + 71 * HOUR);
        assert.equal(await status(), 'pending');
        assert.equal(await invited(), true);
        t.mock.timers.setTime(START + 73 * HOUR);
        assert.equal(await status(), 'expired');
        assert.equal(await invited(), false);
    });
}
