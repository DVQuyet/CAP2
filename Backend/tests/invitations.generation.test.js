process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { updateMyProfile } = require('../src/modules/me/me.controller');

const email = 'moi@example.test';
const accepted = { email, status: 'accepted', accepted_at: '2025-01-01 00:00:00', clan_id: 3, generation: 4 };

for (const [accountEmail, inviteEmail] of [
    ['  MOI@example.test ', email],
    [email, ' MOI@example.test  '],
]) {
    test(`thiếu liên kết họ, khôi phục họ và đời theo email cũ "${accountEmail}" / "${inviteEmail}"`, async t => {
        const state = seedTwoClans(createSqliteDb());
        t.after(() => state.sqlite.close());
        state.insert('accounts', { id: 80, email: accountEmail, profile_completed: 0 });
        state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' });
        state.insert('invitations',
            { ...accepted, email: inviteEmail },
            { ...accepted, email: 'khac@example.test', clan_id: 7 },
            { ...accepted, email: inviteEmail, status: 'pending', accepted_at: null, clan_id: 7 });
        const events = [];
        const res = await call(state, updateMyProfile, 80, { body: { full_name: 'Mai An', gender: '2' }, events });
        assert.equal(res.statusCode, 200);
        assert.deepEqual(state.all('SELECT clan_id, generation FROM people WHERE email = ?', accountEmail),
            [{ clan_id: 3, generation: 4 }]);
        assert.deepEqual(events.map(event => event.room), ['clan_3']);
    });
}

for (const [name, invitations, expected, claims = {}] of [
    ['lời mời sau bỏ trống đời, không lấy lại đời cũ', [accepted, { ...accepted, generation: null }], 1],
    ['không lấy đời của họ khác khi đã có liên kết họ', [accepted, { ...accepted, clan_id: 7, generation: 9 }], 4],
    ['không lấy đời trên phiên của họ khác', [accepted], 4, { invite_clan_id: 7, invite_generation: 9 }],
    ['lời mời mới chưa nhận không thay đời đã chọn', [accepted, { ...accepted, status: 'pending', generation: 6 }], 4],
    ['lời mời sau đã nhận cùng giây thì dùng đời mới', [accepted, { ...accepted, generation: 5 }], 5],
]) {
    test(`hoàn thiện sau khi đăng nhập lại: ${name}`, async t => {
        const state = seedTwoClans(createSqliteDb());
        t.after(() => state.sqlite.close());
        state.insert('accounts', { id: 80, email, profile_completed: 0 });
        state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' });
        state.insert('invitations', ...invitations);
        // Hồ sơ chưa hoàn thiện, liên kết tài khoản với họ đã có từ lúc nhận lời mời.
        state.sqlite.exec(`
            DROP TABLE account_clans;
            CREATE TABLE account_clans (id INTEGER PRIMARY KEY, account_id INT, clan_id INT, person_id INT,
                status TEXT, created_at TEXT, UNIQUE (account_id, clan_id));
        `);
        state.insert('account_clans', { account_id: 80, clan_id: 3, status: 'active' });
        const body = { full_name: 'Mai An', gender: '2' };
        const handler = (req, res) => updateMyProfile({ ...req, user: { ...req.user, ...claims } }, res);
        const res = await call(state, handler, 80, { body });
        assert.equal(res.statusCode, 200);
        assert.deepEqual(state.all('SELECT clan_id, generation FROM people WHERE email = ?', email),
            [{ clan_id: 3, generation: expected }]);
    });
}
