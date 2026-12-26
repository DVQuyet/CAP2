const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { runPendingMigrations } = require('../scripts/sqlFiles');

test('migration kho lưu trữ tạo lại account_json bằng danh sách chỉ cho phép email', async () => {
    const statements = [];
    const db = {
        async query(sql) {
            if (/GET_LOCK/.test(sql)) return [[{ got: 1 }]];
            if (/UPDATE archived_members/.test(sql)) statements.push(sql.replace(/\s+/g, ' '));
            return [[]];
        },
    };
    const dir = path.resolve(__dirname, '../../database/migrations'); // thư mục migration thật của repo
    const applied = await runPendingMigrations(db, { dir, log() {} });
    assert.ok(applied.includes('2026_12_26_archived_members_account_json.sql'));
    assert.equal(statements.length, 1);
    assert.match(statements[0], /SET account_json = CASE/);
    assert.match(statements[0], /JSON_OBJECT\('email', JSON_EXTRACT\(account_json, '\$\.email'\)\)/);
    assert.match(statements[0], /ELSE JSON_OBJECT\(\) END/);
    assert.doesNotMatch(statements[0], /\$\.(?!email')/);
});

test('migration kho lưu trữ: dọn dòng trùng trước rồi mới tạo khóa duy nhất cho mỗi tài khoản', async () => {
    const statements = [];
    const db = {
        async query(sql) {
            if (/GET_LOCK/.test(sql)) return [[{ got: 1 }]];
            if (/archived_members/.test(sql)) statements.push(sql.replace(/\s+/g, ' '));
            return [[]];
        },
    };
    const dir = path.resolve(__dirname, '../../database/migrations');
    const applied = await runPendingMigrations(db, { dir, log() {} });
    const name = '2026_12_26_archived_members_unique_account.sql';
    assert.ok(applied.indexOf(name) > applied.indexOf('2026_12_26_archived_members_account_json.sql'));
    const clean = statements.findIndex((sql) => /^DELETE FROM archived_members .*MAX\(id\).*GROUP BY account_id/.test(sql));
    const index = statements.findIndex((sql) => /CREATE UNIQUE INDEX uk_archived_account ON archived_members \(account_id\)/.test(sql));
    assert.ok(clean >= 0 && index > clean, statements.join('\n'));
});
