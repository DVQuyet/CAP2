const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { runStartupMigrations, runStartupMigrationsOrExit } = require('../src/shared/schema/startupMigrate');

function fixture({ failAt = null, ensureResults = [{ label: 'a', ok: true }, { label: 'b', ok: false, error: 'thiếu quyền' }] } = {}) {
    const order = [];
    const state = { ddlCalls: 0, inDdl: false, outside: [] };
    const step = (name, value) => async () => {
        order.push(name);
        if (!state.inDdl) state.outside.push(name);
        if (failAt === name) throw new Error(`hỏng ở ${name}`);
        return value;
    };
    const db = {
        allowDdl: async (fn) => {
            state.ddlCalls += 1;
            state.inDdl = true;
            try { return await fn(); } finally { state.inDdl = false; }
        },
    };
    const deps = {
        runSchemaFiles: step('runSchemaFiles', []),
        runPendingMigrations: step('runPendingMigrations', []),
        runAllSchemaEnsures: step('runAllSchemaEnsures', ensureResults),
    };
    return { db, deps, order, state };
}

test('khởi động chạy file schema, rồi migration mới, rồi các hàm ensure, tất cả trong allowDdl', async () => {
    const { db, deps, order, state } = fixture();
    const result = await runStartupMigrations(db, { deps });
    assert.deepEqual(order, ['runSchemaFiles', 'runPendingMigrations', 'runAllSchemaEnsures']);
    assert.deepEqual(state.outside, []);
    assert.equal(state.ddlCalls, 2);
    assert.deepEqual([result.sqlOk, result.sqlError, result.ensureResults.length], [true, null, 2]);
});

for (const failAt of ['runSchemaFiles', 'runPendingMigrations']) {
    test(`${failAt} lỗi: không ném ra ngoài, ghi sqlError và không chạy tiếp hàm ensure`, async () => {
        const { db, deps, order } = fixture({ failAt });
        const result = await runStartupMigrations(db, { deps });
        assert.equal(result.sqlOk, false);
        assert.match(result.sqlError, new RegExp(`hỏng ở ${failAt}`));
        assert.deepEqual(result.ensureResults, []);
        assert.ok(!order.includes('runAllSchemaEnsures'));
    });
}

test('file .sql lỗi lúc khởi động: báo rõ và dừng tiến trình với mã 1', async () => {
    const { db, deps } = fixture({ failAt: 'runPendingMigrations' });
    const out = []; const err = []; const exits = [];
    await runStartupMigrationsOrExit(db, { deps, out: (line) => out.push(line), err: (line) => err.push(line), exit: (code) => exits.push(code) });
    assert.deepEqual(exits, [1]);
    assert.deepEqual(out, []);
    assert.match(err[0], /Migrate khi khởi động lỗi, dừng máy chủ: hỏng ở runPendingMigrations/);
});

test('migrate xong: một dòng tổng kết, hàm ensure lỗi chỉ cảnh báo, không dừng tiến trình', async () => {
    const { db, deps } = fixture();
    const out = []; const err = []; const exits = [];
    await runStartupMigrationsOrExit(db, { deps, out: (line) => out.push(line), err: (line) => err.push(line), exit: (code) => exits.push(code) });
    assert.deepEqual(exits, []);
    assert.deepEqual(out, ['Migrate khi khởi động: file .sql xong; ensure 1/2 bước thành công.']);
    assert.deepEqual(err, ['  ✖ b: thiếu quyền']);
});

test('server.js chỉ migrate khi RUN_MIGRATIONS_ON_START=true và không dài thêm', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    const lines = source.split(/\r?\n/);
    const at = lines.findIndex((line) => line.includes('runStartupMigrationsOrExit(db)'));
    assert.ok(at > 0);
    assert.ok(lines.slice(at - 3, at).some((line) => line.includes("String(process.env.RUN_MIGRATIONS_ON_START || '').toLowerCase() === 'true'")));
    assert.equal(source.match(/startupMigrate/g).length, 1);
    assert.doesNotMatch(source, /runAllSchemaEnsures/);
    assert.ok(lines.length <= 212);
});

test('mặc định dùng đúng các hàm của npm run migrate', () => {
    const sqlFiles = require('../scripts/sqlFiles');
    assert.equal(typeof sqlFiles.runSchemaFiles, 'function');
    assert.equal(typeof sqlFiles.runPendingMigrations, 'function');
    assert.equal(typeof require('../src/shared/schema/registry').runAllSchemaEnsures, 'function');
});
