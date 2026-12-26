// Luồng quản lý chạy SQL thật: transaction, khóa dòng họ, giới hạn gói, phạm vi dòng họ, phân trang sự kiện.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { db, NAME_PREFIX, createTempClan, createTempPerson, createTempAccount, cleanupAll } = require('./helpers/fixtures');
const { callController } = require('./helpers/controller');
const tasks = require('../src/modules/manager/eventTask.controller');
const members = require('../src/modules/manager/member.controller');

const ctx = {};
const asUser = (account) => ({ id: account.id, role_id: account.role === 'manager' ? 2 : 3 });
const count = async (sql, params) => Number((await db.query(sql, params))[0][0].n);

before(async () => {
    await cleanupAll();
    ctx.clanA = await createTempClan('MA');
    ctx.clanB = await createTempClan('MB');
    ctx.manager = await createTempAccount({ role: 'manager', clanId: ctx.clanA });
    ctx.member = await createTempAccount({ clanId: ctx.clanA });
    ctx.outsider = await createTempAccount({ clanId: ctx.clanB });
    ctx.user = asUser(ctx.manager);
});

after(async () => {
    await cleanupAll();
    await db.end();
});

test('giao, sửa, hoàn thành, xóa việc: ghi xong mới có thông báo', async () => {
    const created = await callController(tasks.assignTask, {
        user: ctx.user, body: { title: 'ITEST việc', member_account_ids: [ctx.member.id] },
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.task_id;
    const updated = await callController(tasks.updateAssignedTask, {
        user: ctx.user, params: { id: String(id) }, body: { title: 'ITEST việc mới', due_date: '2027-01-05' },
    });
    assert.deepEqual([updated.status, updated.body.notified_count], [200, 1]);

    const [[assignment]] = await db.query('SELECT id FROM manager_task_assignments WHERE task_id = ?', [id]);
    const complete = () => callController(tasks.completeTask, { user: ctx.user, params: { id: String(assignment.id) } });
    assert.equal((await complete()).status, 200);
    await db.query('UPDATE manager_task_assignments SET completed_at = ? WHERE id = ?', ['2026-01-02 03:04:05', assignment.id]);
    assert.equal((await complete()).status, 200, 'xác nhận lại không được thành 404');
    assert.equal(await count("SELECT COUNT(*) n FROM manager_task_assignments WHERE id = ? AND completed_at = '2026-01-02 03:04:05'", [assignment.id]), 1);

    const removed = await callController(tasks.deleteAssignedTask, { user: ctx.user, params: { id: String(id) } });
    assert.deepEqual([removed.status, removed.body.notified_count], [200, 1]);
    assert.equal(await count('SELECT COUNT(*) n FROM notifications WHERE receiver_account_id = ?', [ctx.member.id]), 3);
});

test('không giao việc cho người dòng họ khác, không để lại công việc dở', async () => {
    const body = { title: 'ITEST sai họ', member_account_ids: [ctx.member.id, ctx.outsider.id] };
    assert.equal((await callController(tasks.assignTask, { user: ctx.user, body })).status, 403);
    assert.equal((await callController(tasks.bulkAssignTasks, { user: ctx.user, body: { tasks: [body] } })).status, 403);
    assert.equal(await count("SELECT COUNT(*) n FROM manager_tasks WHERE title = 'ITEST sai họ'", []), 0);
});

test('hai lượt thêm thành viên cùng lúc khi gói còn một chỗ: chỉ một lượt được', async () => {
    const [plan] = await db.query(
        `INSERT INTO plans (code, name, price_vnd, billing_cycle, person_limit, account_limit, is_active)
         VALUES (?, 'ITEST_Small', 0, 'free', 2, 100, 1)`, [`${NAME_PREFIX}SMALL_${ctx.clanA}`]
    );
    const clan = await createTempClan('LIMIT', { withSubscription: false });
    await db.query("INSERT INTO subscriptions (clan_id, plan_id, status, started_at) VALUES (?, ?, 'free', NOW())", [clan, plan.insertId]);
    const user = asUser(await createTempAccount({ role: 'manager', clanId: clan }));
    const results = await Promise.all(['Một', 'Hai'].map((name) => callController(members.createMember, {
        user, body: { first_name: `${NAME_PREFIX}${name}`, birth_date: '1990-01-01' },
    })));
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 403], JSON.stringify(results));
    assert.equal(results.find((r) => r.status === 403).body.code, 'PERSON_LIMIT_REACHED');
    assert.equal(await count('SELECT COUNT(*) n FROM people WHERE clan_id = ?', [clan]), 2);
});

test('email trùng: không để lại hồ sơ mồ côi', async () => {
    const before = await count('SELECT COUNT(*) n FROM people WHERE clan_id = ?', [ctx.clanA]);
    const result = await callController(members.createMember, {
        user: ctx.user, body: { first_name: `${NAME_PREFIX}Trung`, email: ctx.member.email, password: 'NewStrong4789!' },
    });
    assert.deepEqual([result.status, result.body.message], [400, 'Email đã tồn tại trong hệ thống']);
    assert.equal(await count('SELECT COUNT(*) n FROM people WHERE clan_id = ?', [ctx.clanA]), before);
});

test('sự kiện: trạng thái theo ngày, phân trang đủ cả sự kiện trống ngày, con trỏ của họ khác không trả gì', async () => {
    const [[{ today }]] = await db.query("SELECT DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL 7 HOUR, '%Y-%m-%d') AS today");
    const ids = [];
    for (const [title, start] of [['ITEST xưa', '2020-01-01'], ['ITEST nay', today], ['ITEST sau', '2099-01-01']]) {
        const result = await callController(tasks.updateManagerEvent, {
            user: ctx.user, params: { id: String(await insertEvent(ctx.clanA, title)) }, body: { title, start_date: start },
        });
        assert.equal(result.status, 200);
    }
    ids.push(await insertEvent(ctx.clanA, 'ITEST trống 1'), await insertEvent(ctx.clanA, 'ITEST trống 2'));
    const [stored] = await db.query('SELECT status FROM events WHERE clan_id = ? AND start_date IS NOT NULL ORDER BY start_date', [ctx.clanA]);
    assert.deepEqual(stored.map((row) => row.status), ['ended', 'ongoing', 'upcoming']);

    const titles = [];
    let cursor;
    do {
        const { body } = await callController(tasks.getManagerEvents, { user: ctx.user, query: { limit: '2', before_id: cursor } });
        titles.push(...body.events.map((event) => event.title));
        cursor = body.next_before_id;
    } while (cursor && titles.length < 10);
    assert.deepEqual(titles, ['ITEST sau', 'ITEST nay', 'ITEST xưa', 'ITEST trống 2', 'ITEST trống 1']);

    const foreign = await insertEvent(ctx.clanB, 'ITEST họ B', '2098-01-01');
    const leaked = await callController(tasks.getManagerEvents, { user: ctx.user, query: { limit: '9', before_id: String(foreign) } });
    assert.deepEqual(leaked.body.events, []);
    const removed = await callController(tasks.deleteManagerEvent, { user: ctx.user, params: { id: String(foreign) } });
    assert.equal(removed.status, 404);
    assert.equal((await callController(tasks.deleteManagerEvent, { user: ctx.user, params: { id: String(ids[0]) } })).status, 200);
});

async function insertEvent(clanId, title, startDate = null) {
    const [result] = await db.query('INSERT INTO events (clan_id, title, start_date) VALUES (?, ?, ?)', [clanId, title, startDate]);
    return result.insertId;
}

test('kho lưu trữ: hồ sơ đã chuyển họ thì quản lý cũ không xóa được', async () => {
    const target = await createTempAccount({ clanId: ctx.clanA });
    const archived = await callController(members.archiveMember, { user: ctx.user, params: { id: String(target.id) } });
    assert.equal(archived.status, 200);
    const [[row]] = await db.query('SELECT id FROM archived_members WHERE account_id = ?', [target.id]);
    await db.query('DELETE FROM accounts WHERE id = ?', [target.id]);
    await db.query('UPDATE people SET clan_id = ? WHERE id = ?', [ctx.clanB, target.personId]);
    const remove = () => callController(members.deleteArchivedMemberPermanently, { user: ctx.user, params: { id: String(row.id) } });
    assert.equal((await remove()).status, 403);
    assert.equal(await count('SELECT COUNT(*) n FROM people WHERE id = ?', [target.personId]), 1);
    await db.query('UPDATE people SET clan_id = ? WHERE id = ?', [ctx.clanA, target.personId]);
    const removed = await remove();
    assert.deepEqual([removed.status, removed.body.deleted?.deletedPersonIds], [200, [target.personId]]);
});

test('sửa quan hệ: lưu được cha, từ chối thì không ghi gì', async () => {
    const father = await createTempPerson({ clanId: ctx.clanA, name: 'Cha', birthDate: '1950-01-01' });
    const child = await createTempAccount({ clanId: ctx.clanA });
    const save = (parent) => callController(members.updateMemberRelations, {
        user: ctx.user, params: { id: String(child.id) }, body: { mode: 'bloodline', parent_father_id: parent },
    });
    const ok = await save(father);
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(await count('SELECT COUNT(*) n FROM children WHERE person_id = ?', [child.personId]), 1);
    const self = await save(child.personId);
    assert.equal(self.status, 400);
    assert.equal(await count('SELECT COUNT(*) n FROM children WHERE person_id = ?', [child.personId]), 1);
});
