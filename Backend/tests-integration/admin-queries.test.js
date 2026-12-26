// Truy vấn quản trị đã gom lại, chạy trên DB thật. Bảng dùng chung nên chỉ so số liệu của dòng họ tạm hoặc so với câu đếm trực tiếp.
const test = require('node:test');
const assert = require('assert');
const { db, createTempClan, createTempAccount, cleanupAll } = require('./helpers/fixtures');
const { callController } = require('./helpers/controller');
const admin = require('../src/modules/admin/admin.controller');

let clanA, clanB, root, manager, member, memberB;

test.before(async () => {
    clanA = await createTempClan('SOAT-CXBE-E');
    clanB = await createTempClan('SOAT-CXBE-F');
    root = { id: (await createTempAccount({ role: 'admin' })).id, role_id: 1 };
    manager = await createTempAccount({ role: 'manager', clanId: clanA });
    member = await createTempAccount({ role: 'member', clanId: clanA });
    memberB = await createTempAccount({ role: 'member', clanId: clanB });
});
test.after(async () => {
    await cleanupAll();
    await db.end();
});

const listed = async (period) => {
    const { status, body } = await callController(admin.listClans, { user: root, query: { period } });
    assert.strictEqual(status, 200, JSON.stringify(body));
    const pick = (id) => {
        const { member_count, manager_count, task_count, open_task_count, completed_task_count } = body.clans.find((clan) => clan.id === id);
        return [member_count, manager_count, task_count, open_task_count, completed_task_count];
    };
    return [pick(clanA), pick(clanB)];
};

test('danh sách dòng họ: đếm công việc theo trạng thái và kỳ, họ không có công việc trả số 0; không sửa sự kiện', async () => {
    const [event] = await db.query("INSERT INTO events (clan_id, title, event_date) VALUES (?, 'ITEST', '2026-01-02')", [clanA]);
    for (const [daysAgo, statuses] of [[0, ['assigned', 'completed', 'in_progress']], [3, ['completed']], [60, ['assigned']]]) {
        const [task] = await db.query(
            "INSERT INTO manager_tasks (manager_account_id, clan_id, title, created_at) VALUES (?, ?, 'ITEST', DATE_SUB(NOW(), INTERVAL ? DAY))",
            [manager.id, clanA, daysAgo]
        );
        for (const [index, status] of statuses.entries()) {
            const who = [member, manager, memberB][index];
            await db.query(
                'INSERT INTO manager_task_assignments (task_id, member_account_id, member_person_id, status) VALUES (?, ?, ?, ?)',
                [task.insertId, who.id, who.personId, status]
            );
        }
    }
    assert.deepStrictEqual(await listed('all'), [[2, 1, 5, 3, 2], [1, 0, 0, 0, 0]]);
    assert.deepStrictEqual((await listed('week'))[0], [2, 1, 4, 2, 2]);
    assert.deepStrictEqual((await listed('day'))[0].slice(2), [3, 2, 1]);
    const tasks = await callController(admin.getTasksByClan, { user: root, params: { clanId: String(clanA) } });
    assert.strictEqual(tasks.body.tasks.length, 5);
    const [[saved]] = await db.query('SELECT start_date, end_date FROM events WHERE id = ?', [event.insertId]);
    assert.deepStrictEqual({ ...saved }, { start_date: null, end_date: null }, 'mở danh sách không được sửa ngày sự kiện');
});

test('bảng điều khiển: các tổng khớp câu đếm trực tiếp', async () => {
    const count = async (table) => Number((await db.query(`SELECT COUNT(*) AS n FROM ${table}`))[0][0].n);
    const { status, body } = await callController(admin.getDashboardStats, { user: root });
    assert.strictEqual(status, 200);
    assert.deepStrictEqual(body.stats, {
        total_accounts: await count('accounts'), total_members: await count('people'), total_clans: await count('clans'),
        total_events: await count('events'), total_media: await count('media_files'),
    });
    assert.strictEqual(body.plan_distribution.reduce((sum, item) => sum + item.total, 0), body.stats.total_clans);
    assert.strictEqual(body.monthly_clans.length, 12);
});

test('cập nhật tài khoản: vai trò mới quyết định account_clans; lỗi giữa chừng hoàn tác tất cả', async () => {
    const update = (body) => callController(admin.updateAccountAccess, { user: root, params: { id: String(memberB.id) }, body });
    const state = async () => {
        const [[account]] = await db.query('SELECT email, role_id, status FROM accounts WHERE id = ?', [memberB.id]);
        const [clans] = await db.query("SELECT clan_id FROM account_clans WHERE account_id = ? AND status = 'active' ORDER BY clan_id", [memberB.id]);
        return [account.email, account.role_id, account.status, clans.map((row) => row.clan_id)];
    };
    assert.strictEqual((await update({ role_id: 2, clan_id: clanB, display_name: 'ITEST_đổi' })).status, 200);
    assert.deepStrictEqual(await state(), [memberB.email, 2, 'active', [clanB]]);
    const failed = await update({ email: 'itest_khac@example.test', status: 'rejected', clan_id: 2000000000 });
    assert.deepStrictEqual([failed.status, failed.body.message], [400, 'Dòng họ không tồn tại']);
    assert.deepStrictEqual(await state(), [memberB.email, 2, 'active', [clanB]]);
    assert.strictEqual((await update({ role_id: 3 })).status, 200);
    assert.deepStrictEqual(await state(), [memberB.email, 3, 'active', []]);
    const [[person]] = await db.query('SELECT display_name, clan_id FROM people WHERE id = ?', [memberB.personId]);
    assert.deepStrictEqual({ ...person }, { display_name: 'ITEST_đổi', clan_id: clanB });
});
