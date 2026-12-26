const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BASELINE, listSchemaFiles, splitSqlStatements } = require('../scripts/sqlFiles');

const root = path.resolve(__dirname, '../../database');
const file = '2026_12_27_posts_indexes.sql';
const read = (dir, name) => splitSqlStatements(fs.readFileSync(path.join(root, dir, name), 'utf8'));

const indexes = {
    idx_posts_author_created: ['author_id', 'created_at'],
    idx_posts_clan_status_created: ['clan_id', 'status', 'created_at', 'id'],
};

// Cột và chỉ mục của bảng posts lấy từ schema thật của repo, không nối DB.
function postsTable() {
    for (const name of listSchemaFiles(path.join(root, 'schema'))) {
        const sql = read('schema', name).find((item) => /^CREATE TABLE IF NOT EXISTS `posts`/.test(item));
        if (!sql) continue;
        return {
            columns: new Set([...sql.matchAll(/^\s*`(\w+)` /gm)].map((m) => m[1])),
            indexes: new Set([...sql.matchAll(/^\s*(?:UNIQUE )?KEY `(\w+)`/gm)].map((m) => m[1])),
        };
    }
    return null;
}

test('file chỉ mục bài viết tách được câu lệnh và đứng sau mốc migrate', () => {
    const statements = read('migrations', file);
    assert.equal(statements.length, Object.keys(indexes).length * 5);
    assert.ok(file > BASELINE);
    const existing = fs.readdirSync(path.join(root, 'migrations')).filter((name) => name.endsWith('.sql') && name < file);
    assert.ok(existing.includes('2026_12_26_calendar_runtime_schema.sql'));
});

test('mỗi chỉ mục một khối tự kiểm, chỉ dùng cột có thật của bảng posts', () => {
    const posts = postsTable();
    assert.ok(posts, 'không thấy bảng posts trong database/schema');
    const statements = read('migrations', file).map((sql) => sql.replace(/\s+/g, ' '));
    for (const [name, columns] of Object.entries(indexes)) {
        for (const column of columns) assert.ok(posts.columns.has(column), `${name}: thiếu cột ${column}`);
        assert.ok(!posts.indexes.has(name), `${name} đã có trong schema gốc`);
        const check = `SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND INDEX_NAME = '${name}')`;
        const at = statements.indexOf(check);
        assert.ok(at >= 0, `${name}: thiếu câu kiểm`);
        assert.deepEqual(statements.slice(at + 1, at + 5), [
            `SET @ddl := IF(@has = 0, 'CREATE INDEX ${name} ON posts (${columns.join(', ')})', 'SELECT 1')`,
            'PREPARE stmt FROM @ddl', 'EXECUTE stmt', 'DEALLOCATE PREPARE stmt',
        ]);
    }
});

test('file chỉ mục bài viết không sửa, không xóa dữ liệu hay cấu trúc cũ', () => {
    const text = fs.readFileSync(path.join(root, 'migrations', file), 'utf8');
    assert.doesNotMatch(text, /^\s*DELIMITER/im);
    for (const sql of read('migrations', file)) {
        assert.doesNotMatch(sql, /^(UPDATE|DELETE|DROP|TRUNCATE|INSERT|ALTER)\b/i, sql);
        assert.doesNotMatch(sql, /\b(DROP|DELETE|TRUNCATE)\b/i, sql);
    }
});
