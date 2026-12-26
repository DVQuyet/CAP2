// Giới hạn gói khi duyệt, nhận lời mời, chuyển họ; dò mã đặt lại; thông báo duyệt; danh sách người ẩn. Chạy SQL thật.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('../node_modules/bcryptjs');
const { db, NAME_PREFIX, createTempClan, createTempPerson, createTempAccount, cleanupAll } = require('./helpers/fixtures');
const { callController } = require('./helpers/controller');
const moderation = require('../src/modules/manager/moderation.controller');
const members = require('../src/modules/manager/member.controller');
const auth = require('../src/modules/auth/auth.controller');
const invitations = require('../src/modules/invitations/invitation.controller');
const me = require('../src/modules/me/me.controller');
const memories = require('../src/modules/member/memberMemory.controller');
const { hashInviteToken } = require('../src/modules/invitations/invitation.service');

const PASSWORD = 'Matkhau#Moi2026';
const asUser = (account) => ({ id: account.id, role_id: { admin: 1, manager: 2, member: 3 }[account.role] });
const one = async (sql, params) => (await db.query(sql, params))[0][0];

// Dòng họ có gói cho đúng `people` người và `accounts` tài khoản.
async function clanWithLimit(label, { people = 100, accounts = 100 }) {
    const clanId = await createTempClan(label, { withSubscription: false });
    const [plan] = await db.query(
        `INSERT INTO plans (code, name, price_vnd, billing_cycle, person_limit, account_limit, is_active)
         VALUES (?, 'ITEST_Nho', 0, 'free', ?, ?, 1)`, [`${NAME_PREFIX}${label}_${clanId}`, people, accounts]
    );
    await db.query("INSERT INTO subscriptions (clan_id, plan_id, status, started_at) VALUES (?, ?, 'free', NOW())", [clanId, plan.insertId]);
    return clanId;
}
async function invite(clanId, email, role = 'member') {
    const token = `itest_${Math.random().toString(36).slice(2)}`;
    const admin = await createTempAccount({ role: 'admin' });
    await db.query(
        `INSERT INTO invitations (email, token_hash, invited_by_account_id, clan_id, role, status, expires_at)
         VALUES (?, ?, ?, ?, ?, 'pending', DATE_ADD(NOW(), INTERVAL 2 DAY))`, [email, hashInviteToken(token), admin.id, clanId, role]
    );
    return () => callController(invitations.acceptInvitation, { body: { token, password: PASSWORD, confirm_password: PASSWORD } });
}

before(cleanupAll);
after(async () => {
    await cleanupAll();
    await db.end();
});

test('hai lượt duyệt cùng lúc khi còn một chỗ: một lượt được; giữ vai trò; người được duyệt có thông báo lưu lại', async () => {
    const clan = await clanWithLimit('DUYET', { accounts: 2 });
    const manager = await createTempAccount({ role: 'manager', clanId: clan });
    const pending = [await createTempAccount({ role: 'manager', clanId: clan, status: 'pending' }),
        await createTempAccount({ clanId: clan, status: 'pending' })];
    const results = await Promise.all(pending.map((account) => callController(moderation.approveUser, {
        user: asUser(manager), params: { id: String(account.id) },
    })));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 403], JSON.stringify(results));
    const winner = pending[results.findIndex((r) => r.status === 200)];
    const loser = pending[results.findIndex((r) => r.status === 403)];
    const row = await one('SELECT status, role_id FROM accounts WHERE id = ?', [winner.id]);
    assert.deepEqual([row.status, Number(row.role_id)], ['active', asUser(winner).role_id]);
    assert.equal((await one('SELECT status FROM accounts WHERE id = ?', [loser.id])).status, 'pending');
    const notice = await one("SELECT title, link_url, is_read FROM notifications WHERE receiver_account_id = ? AND type = 'approval_result'", [winner.id]);
    assert.equal(notice.link_url, '/user/dashboard');
});

test('gửi nhiều mã sai cùng lúc: chỉ được thử số lần cho phép, sau đó mã đúng cũng bị từ chối', async () => {
    const account = await createTempAccount({ clanId: await createTempClan('MA6') });
    await db.query('INSERT INTO password_reset_tokens (account_id, code_hash, expires_at, failed_attempts) VALUES (?, ?, ?, 0)',
        [account.id, await bcrypt.hash('123456', 4), new Date(Date.now() + 600000)]);
    const reset = (code) => callController(auth.resetPasswordWithCode, { body: { email: account.email, code, new_password: PASSWORD } });
    const wrong = await Promise.all(Array.from({ length: 12 }, (_, i) => reset(String(200000 + i))));
    assert.ok(wrong.every((r) => r.status === 400));
    assert.equal(Number((await one('SELECT failed_attempts n FROM password_reset_tokens WHERE account_id = ?', [account.id])).n), 5);
    assert.equal((await reset('123456')).status, 400);
});

test('nhận lời mời: họ đã đầy thì 403 và không tạo tài khoản; lời mời họ khác không mở khóa tài khoản đang chờ', async () => {
    const full = await clanWithLimit('DAY', { accounts: 1 });
    await createTempAccount({ role: 'manager', clanId: full });
    const email = `itest_moi_${Date.now()}@example.test`;
    const refused = await (await invite(full, email))();
    assert.deepEqual([refused.status, refused.body.code], [403, 'ACCOUNT_LIMIT_REACHED'], JSON.stringify(refused.body));
    assert.equal(await one('SELECT id FROM accounts WHERE email = ?', [email]), undefined);

    const other = await createTempAccount({ clanId: await createTempClan('HOA'), status: 'pending' });
    const wide = await createTempClan('HOB');
    const cross = await (await invite(wide, other.email))();
    assert.deepEqual([cross.status, cross.body.code], [409, 'ACCOUNT_IN_OTHER_CLAN'], JSON.stringify(cross.body));
    assert.equal((await one('SELECT status FROM accounts WHERE id = ?', [other.id])).status, 'pending');

    const fine = await (await invite(wide, `itest_duoc_${Date.now()}@example.test`))();
    assert.equal(fine.status, 200, JSON.stringify(fine.body));
});

test('admin chuyển người sang họ đã đầy: 403, người vẫn ở họ cũ', async () => {
    const from = await createTempClan('TU');
    const full = await clanWithLimit('DEN', { people: 1 });
    await createTempPerson({ clanId: full });
    const moving = await createTempAccount({ clanId: from });
    const admin = await createTempAccount({ role: 'admin' });
    const moved = await callController(members.updateMemberByManager, {
        user: asUser(admin), params: { id: String(moving.id) }, body: { clan_id: full },
    });
    assert.deepEqual([moved.status, moved.body.code], [403, 'PERSON_LIMIT_REACHED'], JSON.stringify(moved.body));
    assert.equal(Number((await one('SELECT clan_id FROM people WHERE id = ?', [moving.personId])).clan_id), from);
});

test('chọn người đọc kỷ niệm, chọn hồ sơ: thành viên không thấy người bị ẩn; người đã lưu trữ không hiện', async () => {
    const clan = await createTempClan('AN');
    const manager = await createTempAccount({ role: 'manager', clanId: clan });
    const member = await createTempAccount({ clanId: clan });
    const hidden = await createTempAccount({ clanId: clan });
    const archived = await createTempAccount({ clanId: clan });
    await db.query("INSERT INTO families (clan_id, father_id, mother_id, visibility) VALUES (?, ?, ?, 'managers')", [clan, member.personId, hidden.personId]);
    await db.query('INSERT INTO archived_members (account_id, archived_by_account_id, clan_id, account_json, person_json) VALUES (?, ?, ?, ?, ?)',
        [archived.id, manager.id, clan, '{}', JSON.stringify({ id: archived.personId })]);
    const people = async (account) => (await callController(me.listContextPeople, { user: asUser(account) })).body.people.map((p) => p.id);
    const readers = async (account) => {
        const { body } = await callController(memories.getMemoryReaderOptions, { user: asUser(account) });
        return body.readers.map((r) => r.person_id);
    };
    for (const list of [people, readers]) {
        const [seen, all] = [await list(member), await list(manager)];
        assert.ok(!seen.includes(hidden.personId), 'thành viên không thấy người bị ẩn');
        assert.ok(all.includes(hidden.personId), 'quản lý vẫn thấy');
        assert.ok(!seen.includes(archived.personId) && !all.includes(archived.personId), 'người đã lưu trữ không hiện');
    }
});
