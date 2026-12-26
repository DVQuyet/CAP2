const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const db = require('../src/config/db');
const repo = require('../src/modules/genealogy/gedcomImport.repository');

async function connection(t) {
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    const mock = createMockDb(() => [[]]);
    const conn = await db.getConnection();
    const release = t.mock.method(conn, 'release');
    db.getConnection = async () => conn;
    return { conn, release, steps: () => mock.calls.map(c => c.sql) };
}

test('đặt mức cô lập trước BEGIN chỉ cho giao dịch ghi, trả kết quả sau commit', async (t) => {
    const { conn, steps, release } = await connection(t);
    const result = await repo.transaction(async current => {
        assert.equal(current, conn);
        assert.deepEqual(steps(), ['SET TRANSACTION ISOLATION LEVEL READ COMMITTED', 'BEGIN']);
        assert.equal(release.mock.callCount(), 0);
        return { import_id: 42 };
    }, { readCommitted: true });
    assert.deepEqual(result, { import_id: 42 });
    assert.equal(steps().at(-1), 'COMMIT');
    assert.equal(release.mock.callCount(), 1);
});

test('không đặt được mức cô lập thì không thực thi công việc', async (t) => {
    const { conn, release, steps } = await connection(t);
    const work = t.mock.fn();
    t.mock.method(conn, 'query', async () => { throw new Error('isolation'); });
    await assert.rejects(repo.transaction(work, { readCommitted: true }), /isolation/);
    assert.equal(work.mock.callCount(), 0);
    assert.ok(!steps().includes('BEGIN'));
    assert.equal(release.mock.callCount(), 1);
});

test('commit lỗi phải rollback trước khi trả kết nối', async (t) => {
    const { conn, release, steps } = await connection(t);
    t.mock.method(conn, 'commit', async () => { throw new Error('commit'); });
    await assert.rejects(repo.transaction(async () => 1), /commit/);
    assert.deepEqual(steps(), ['BEGIN', 'ROLLBACK']);
    assert.equal(release.mock.callCount(), 1);
});

test('rollback cũng thất bại vẫn trả kết nối đúng một lần', async (t) => {
    const { conn, release, steps } = await connection(t);
    const rollback = t.mock.method(conn, 'rollback', async () => { throw new Error('rollback'); });
    await assert.rejects(repo.transaction(async () => { throw new Error('ghi'); }));
    assert.equal(rollback.mock.callCount(), 1);
    assert.ok(!steps().includes('COMMIT'));
    assert.equal(release.mock.callCount(), 1);
});
