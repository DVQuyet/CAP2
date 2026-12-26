// Sửa lỗi cây/khu admin ngày 26/12, kiểm trên DB thử: những chỗ phụ thuộc khóa duy nhất, khóa ngoại và mã lỗi thật của DB.
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { db, createTempClan, createTempPerson, createTempAccount, cleanupAll } = require('./helpers/fixtures');
const { callController } = require('./helpers/controller');
const { splitSqlStatements } = require('../scripts/sqlFiles');
const tree = require('../src/modules/genealogy/tree.controller');
const admin = require('../src/modules/admin/admin.controller');
const manager = require('../src/modules/manager/manager.controller');

let clan, other, root, chief;
const one = async (sql, params) => (await db.query(sql, params))[0][0];
const call = (handler, options = {}) => callController(handler, { user: root, ...options });
const ok = (result, status = 200) => assert.strictEqual(result.status, status, JSON.stringify(result.body));

test.before(async () => {
    const { name } = await one('SELECT DATABASE() AS name');
    assert.match(String(name), /test|_ci$/, 'chỉ chạy trên DB thử');
    clan = await createTempClan('CAY-A');
    other = await createTempClan('CAY-B');
    root = { id: (await createTempAccount({ role: 'admin' })).id, role_id: 1 };
    const account = await createTempAccount({ role: 'manager', clanId: clan });
    chief = { id: account.id, role_id: 2, personId: account.personId };
});
test.after(async () => {
    await cleanupAll();
    await db.end();
});

test('xóa khỏi cây rồi phục hồi: kho chỉ có email, mật khẩu trong accounts giữ nguyên', async () => {
    const member = await createTempAccount({ role: 'member', clanId: clan });
    const before = await one('SELECT password, status, role_id FROM accounts WHERE id = ?', [member.id]);
    ok(await call(tree.deleteTreePerson, { user: chief, params: { id: String(member.personId) } }));
    const saved = await one('SELECT id, account_json FROM archived_members WHERE account_id = ?', [member.id]);
    assert.deepStrictEqual(typeof saved.account_json === 'string' ? JSON.parse(saved.account_json) : saved.account_json, { email: member.email });
    ok(await call(manager.restoreArchivedMember, { user: chief, params: { id: String(saved.id) } }));
    assert.strictEqual(await one('SELECT id FROM archived_members WHERE account_id = ?', [member.id]), undefined);
    assert.deepStrictEqual(await one('SELECT password, status, role_id FROM accounts WHERE id = ?', [member.id]), before);
    const self = await call(tree.deleteTreePerson, { user: chief, params: { id: String(chief.personId) } });
    assert.strictEqual(self.status, 400);
});

test('cặp vợ chồng đảo vai và gia đình một phụ huynh đảo vai: báo trùng hoặc dùng lại, không vướng khóa duy nhất', async () => {
    const [a, b, c, child] = await Promise.all(['a', 'b', 'c', 'con'].map((name) => createTempPerson({ clanId: clan, name, gender: null })));
    const family = (body) => call(tree.createFamily, { body: { clan_id: clan, ...body } });
    ok(await family({ father_id: a, mother_id: b }), 201);
    ok(await family({ mother_id: c }), 201);
    for (const body of [{ father_id: b, mother_id: a }, { father_id: c }]) {
        const result = await family(body);
        assert.deepStrictEqual([result.status, result.body.code], [400, 'DUPLICATE_SPOUSE_FAMILY']);
    }
    ok(await call(tree.linkRelations, { body: { person_id: child, parent_father_id: b, parent_mother_id: a } }));
    const [rows] = await db.query('SELECT father_id, mother_id FROM families WHERE clan_id = ? AND (father_id = ? OR mother_id = ?)', [clan, a, a]);
    assert.deepStrictEqual(rows.map((row) => [row.father_id, row.mother_id]), [[b, a]]);
});

test('chuyển dòng họ: còn quan hệ thì chặn, không còn thì chuyển được; sửa một phần giữ trường khác', async () => {
    const [father, child, single] = await Promise.all(['cha', 'con', 'lẻ'].map((name) => createTempPerson({ clanId: clan, name })));
    ok(await call(tree.linkRelations, { body: { person_id: child, parent_father_id: father } }));
    for (const id of [father, child]) {
        assert.strictEqual((await call(tree.updateTreePerson, { params: { id: String(id) }, body: { clan_id: other } })).status, 400);
        assert.strictEqual((await call(admin.updateMember, { params: { id: String(id) }, body: { clan_id: other } })).status, 400);
        assert.strictEqual((await one('SELECT clan_id FROM people WHERE id = ?', [id])).clan_id, clan);
    }
    const before = await one('SELECT display_name, generation, gender FROM people WHERE id = ?', [single]);
    const moved = await call(admin.updateMember, { params: { id: String(single) }, body: { clan_id: other, hometown: 'Huế' } });
    ok(moved);
    assert.strictEqual(moved.events.length, 2);
    assert.deepStrictEqual({ ...(await one('SELECT display_name, generation, gender, clan_id, hometown FROM people WHERE id = ?', [single])) },
        { ...before, clan_id: other, hometown: 'Huế' });
});

test('ngày không có thật, chữ quá dài, số quá lớn: 400, không ghi gì', async () => {
    const id = await createTempPerson({ clanId: clan, name: 'giá trị' });
    const params = { id: String(id) };
    for (const body of [{ birth_date: '1950-02-31' }, { birth_date: 'abc' }, { phone: '0'.repeat(25) }, { generation: 9999999999 }]) {
        const result = await call(tree.updateTreePerson, { params, body });
        assert.strictEqual(result.status, 400, JSON.stringify([body, result.body]));
    }
    const created = await call(tree.createPerson, { body: { clan_id: clan, display_name: 'ITEST_ngày sai', is_living: 0, death_date: '1950-02-31' } });
    assert.strictEqual(created.status, 400, JSON.stringify(created.body));
    assert.strictEqual(await one("SELECT id FROM people WHERE clan_id = ? AND display_name = 'ITEST_ngày sai'", [clan]), undefined);
    assert.strictEqual((await call(admin.createEvent, { body: { clan_id: clan, title: 'ITEST', event_date: '2026-02-31' } })).status, 400);
});

test('xóa dòng họ: giữ admin và tài khoản có hồ sơ ở họ khác', async () => {
    const gone = await createTempClan('CAY-XOA');
    const inside = await createTempAccount({ role: 'member', clanId: gone });
    const boss = await createTempAccount({ role: 'admin', clanId: gone });
    const guest = await createTempAccount({ role: 'manager', clanId: other });
    const guestPerson = await createTempPerson({ clanId: gone, name: 'khách' });
    await db.query("INSERT INTO account_clans (account_id, clan_id, person_id, status) VALUES (?, ?, ?, 'active')", [guest.id, gone, guestPerson]);
    const result = await call(admin.deleteClan, { params: { clanId: String(gone) } });
    ok(result);
    assert.strictEqual(result.body.deleted_account_count, 1);
    const [left] = await db.query('SELECT id, person_id FROM accounts WHERE id IN (?) ORDER BY id', [[inside.id, boss.id, guest.id]]);
    assert.deepStrictEqual(left.map((row) => [row.id, row.person_id]), [[boss.id, null], [guest.id, guest.personId]]);
    const [links] = await db.query('SELECT clan_id FROM account_clans WHERE account_id = ?', [guest.id]);
    assert.deepStrictEqual(links.map((row) => row.clan_id), [other]);
});

test('migration khóa duy nhất của kho lưu trữ: câu dọn giữ dòng mới nhất (chạy trên bảng thử riêng)', async () => {
    const file = path.join(__dirname, '../../database/migrations/2026_12_26_archived_members_unique_account.sql');
    const [clean] = splitSqlStatements(fs.readFileSync(file, 'utf8'));
    const connection = await db.getConnection();
    try {
        // Bảng thường: MySQL không cho một câu mở bảng TEMPORARY hai lần (ER_CANT_REOPEN_TABLE), TiDB thì cho.
        await connection.query('DROP TABLE IF EXISTS itest_archive');
        await connection.query('CREATE TABLE itest_archive (id INT PRIMARY KEY, account_id INT NULL)');
        await connection.query('INSERT INTO itest_archive VALUES (1, 5), (2, 5), (3, -7), (4, NULL), (5, NULL), (6, 8), (7, 5)');
        await connection.query(clean.replaceAll('archived_members', 'itest_archive'));
        const [rows] = await connection.query('SELECT id FROM itest_archive ORDER BY id');
        assert.deepStrictEqual(rows.map((row) => row.id), [3, 4, 5, 6, 7]);
    } finally {
        await connection.query('DROP TABLE IF EXISTS itest_archive');
        connection.release();
    }
});
