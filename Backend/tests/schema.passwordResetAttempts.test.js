const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BASELINE, splitSqlStatements } = require('../scripts/sqlFiles');

const root = path.resolve(__dirname, '../../database');
const FILE = '2026_12_26_password_reset_failed_attempts.sql';
const read = (dir, name) => splitSqlStatements(fs.readFileSync(path.join(root, dir, name), 'utf8')).map((sql) => sql.replace(/\s+/g, ' '));

test('migration thêm cột đếm sai mã chỉ khi thiếu, cùng định nghĩa với schema gốc', () => {
    const [check, choose, ...rest] = read('migrations', FILE);
    assert.match(check, /^SET @has := \(SELECT COUNT\(\*\) FROM INFORMATION_SCHEMA\.COLUMNS WHERE TABLE_SCHEMA = DATABASE\(\) AND TABLE_NAME = 'password_reset_tokens' AND COLUMN_NAME = 'failed_attempts'\)$/);
    assert.equal(choose, "SET @ddl := IF(@has = 0, 'ALTER TABLE password_reset_tokens ADD COLUMN failed_attempts INT NOT NULL DEFAULT 0', 'SELECT 1')");
    assert.deepEqual(rest, ['PREPARE stmt FROM @ddl', 'EXECUTE stmt', 'DEALLOCATE PREPARE stmt']);
    const table = read('schema', 'init.sql').find((sql) => sql.startsWith('CREATE TABLE IF NOT EXISTS `password_reset_tokens`'));
    assert.match(table, /`failed_attempts` int NOT NULL DEFAULT '?0'?/i);
});

test('file nằm sau mốc BASELINE nên npm run migrate có chạy', () => {
    assert.ok(FILE > BASELINE);
});
