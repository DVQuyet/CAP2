// Pool kết nối nhỏ: đang giữ một kết nối mà mượn thêm thì khi hết pool các yêu cầu chờ nhau.
// ensureArchivedMembersTable và withoutHiddenPeople phải dùng luôn kết nối người gọi đang giữ.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/config/db');
const { withoutHiddenPeople } = require('../src/modules/genealogy/hiddenPeople.service');

const ARCHIVE = require.resolve('../src/modules/manager/archive.service');
const freshArchive = () => { delete require.cache[ARCHIVE]; return require(ARCHIVE); };

function recorders(heldQuery = async () => [[]]) {
    const pool = [];
    const held = [];
    db.query = async (sql) => { pool.push(String(sql).replace(/\s+/g, ' ').trim()); return [[]]; };
    const connection = { query: async (sql, params) => { held.push(String(sql).replace(/\s+/g, ' ').trim()); return heldQuery(sql, params); } };
    return { pool, held, connection };
}

test('ensureArchivedMembersTable: đang giữ kết nối và bảng đã có thì không mượn thêm từ pool, không chạy CREATE', async () => {
    const { ensureArchivedMembersTable } = freshArchive();
    const { pool, held, connection } = recorders();
    await ensureArchivedMembersTable(connection);
    await ensureArchivedMembersTable(connection);
    assert.deepEqual(pool, []);
    assert.deepEqual(held, ['SELECT 1 FROM archived_members LIMIT 0']);
});

test('ensureArchivedMembersTable: bảng chưa có thì vẫn tạo qua pool như cũ; lỗi khác không bị nuốt', async () => {
    const missing = Object.assign(new Error('no table'), { code: 'ER_NO_SUCH_TABLE' });
    let { ensureArchivedMembersTable } = freshArchive();
    const first = recorders(async () => { throw missing; });
    await ensureArchivedMembersTable(first.connection);
    assert.equal(first.pool.length, 1);
    assert.match(first.pool[0], /^CREATE TABLE IF NOT EXISTS archived_members/);

    ({ ensureArchivedMembersTable } = freshArchive());
    const second = recorders(async () => { throw Object.assign(new Error('mất kết nối'), { code: 'PROTOCOL_CONNECTION_LOST' }); });
    await assert.rejects(ensureArchivedMembersTable(second.connection), /mất kết nối/);
    assert.deepEqual(second.pool, []);
});

test('ensureArchivedMembersTable: không truyền kết nối thì như cũ (tạo qua pool, chỉ một lần)', async () => {
    const { ensureArchivedMembersTable } = freshArchive();
    const { pool } = recorders();
    await ensureArchivedMembersTable();
    await ensureArchivedMembersTable();
    assert.equal(pool.length, 1);
});

test('withoutHiddenPeople: có kết nối đang giữ thì đọc gia đình và con trên đó, kết quả lọc như cũ', async () => {
    const answer = (sql) => (/FROM families WHERE clan_id/.test(sql)
        ? [[{ id: 1, father_id: 1, mother_id: 2, visibility: 'managers' }]] : [[]]);
    const { pool, held, connection } = recorders(async (sql) => answer(sql));
    const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const viaHeld = await withoutHiddenPeople(4, { role_id: 3 }, rows, (row) => row.id, connection);
    assert.deepEqual(pool, []);
    assert.equal(held.length, 2);

    db.query = async (sql) => answer(String(sql));
    const viaPool = await withoutHiddenPeople(4, { role_id: 3 }, rows, (row) => row.id);
    assert.deepEqual(viaHeld, viaPool);
    assert.ok(viaHeld.length < rows.length);
});
