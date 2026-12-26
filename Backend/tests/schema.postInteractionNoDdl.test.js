const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { STEPS } = require('../src/shared/schema/registry');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');

test('thích và bình luận bài viết không còn tự tạo bảng lúc chạy', () => {
    for (const name of ['memberPosts.helpers.js', 'memberPostInteraction.controller.js', 'member.controller.js']) {
        const source = read('src', 'modules', 'member', name);
        assert.doesNotMatch(source, /ensurePostInteractionTables/, name);
    }
    assert.doesNotMatch(read('src', 'modules', 'member', 'memberPosts.helpers.js'), /CREATE TABLE/);
    assert.ok(!STEPS.some(([label]) => label === 'posts interaction'));
});

test('database/schema/init.sql tạo đủ cột và chỉ mục của post_likes, post_comments', () => {
    const { splitSqlStatements } = require('../scripts/sqlFiles');
    const statements = splitSqlStatements(read('..', 'database', 'schema', 'init.sql'));
    const tableSql = (table) => statements.find((sql) => sql.startsWith('CREATE TABLE IF NOT EXISTS `' + table + '`'));
    // Các phần mà hàm ensurePostInteractionTables cũ từng tạo.
    const expected = {
        post_likes: ['`id` int NOT NULL AUTO_INCREMENT', '`post_id` int NOT NULL', '`person_id` int NOT NULL', '`created_at` timestamp',
            'PRIMARY KEY (`id`)', 'UNIQUE KEY `UK_post_person` (`post_id`,`person_id`)', 'KEY `FK_PostLikes_Person` (`person_id`)'],
        post_comments: ['`id` int NOT NULL AUTO_INCREMENT', '`post_id` int NOT NULL', '`person_id` int NOT NULL', '`parent_id` int DEFAULT NULL',
            '`content` text COLLATE utf8mb4_unicode_ci NOT NULL', '`created_at` timestamp', 'PRIMARY KEY (`id`)',
            'KEY `idx_comment_post` (`post_id`)', 'KEY `FK_Comments_Person` (`person_id`)', 'KEY `FK_Comments_Parent` (`parent_id`)'],
    };
    for (const [table, parts] of Object.entries(expected)) {
        const sql = tableSql(table);
        assert.ok(sql, table);
        for (const part of parts) assert.ok(sql.includes(part), `${table}: ${part}`);
    }
});
