// Trang chủ công khai: danh sách không kéo nội dung dài của bài tin ra khỏi DB, kết quả giống hệt cách đọc SELECT * trước đây.
require('./setup.env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const db = require('../src/config/db');
const service = require('../src/modules/site-content/siteContent.service');
const { mapSectionPublic } = require('../src/modules/site-content/siteContent.mapper');

const ARTICLE = 'Đoạn văn dài. '.repeat(3000);
const CONTENTS = [[null, null], ['', ''], [ARTICLE, null], [null, ARTICLE], ['', ARTICLE], ['0', ''], [' ', null]];

function openDb({ withContent = true } = {}) {
    const sqlite = new DatabaseSync(':memory:');
    const text = (names) => names.flatMap((name) => [`${name}_vi TEXT`, `${name}_en TEXT`]).join(', ');
    sqlite.exec(`CREATE TABLE landing_sections (id INTEGER PRIMARY KEY, section_key TEXT, sort_order INT, is_visible INT, items_custom INT, image_url TEXT, ${text(['tag', 'title', 'body', 'quote'])})`);
    sqlite.exec(`CREATE TABLE landing_items (id INTEGER PRIMARY KEY, section_id INT, sort_order INT, is_visible INT, image_url TEXT, link_url TEXT, icon TEXT, ${text(['title', 'body', 'meta', 'link_label', ...(withContent ? ['content'] : [])])})`);
    sqlite.exec("INSERT INTO landing_sections (id, section_key, sort_order, is_visible, items_custom, title_vi) VALUES (1, 'news', 50, 1, 1, 'Tin'), (2, 'guide', 60, 1, 0, 'Hướng dẫn')");
    CONTENTS.forEach(([vi, en], index) => {
        const extra = withContent ? [vi, en] : [];
        sqlite.prepare(`INSERT INTO landing_items (section_id, sort_order, is_visible, title_vi, title_en, link_url${withContent ? ', content_vi, content_en' : ''}) VALUES (1, ?, ?, ?, ?, '/x'${extra.map(() => ', ?').join('')})`)
            .run(100 - index, index === 3 ? 0 : 1, `Bài ${index}`, index % 2 ? null : `Post ${index}`, ...extra);
    });
    const read = { bytes: 0, queries: [] };
    db.query = async (sql, params = []) => {
        read.queries.push(sql);
        try {
            const rows = sqlite.prepare(sql).all(...params).map((row) => ({ ...row }));
            read.bytes += Buffer.byteLength(JSON.stringify(rows));
            return [rows];
        } catch (error) {
            // MySQL báo cột lạ bằng mã này.
            throw /no such column/.test(error.message) ? Object.assign(error, { code: 'ER_BAD_FIELD_ERROR' }) : error;
        }
    };
    const old = (lang) => {
        const sections = sqlite.prepare('SELECT * FROM landing_sections ORDER BY sort_order, id').all();
        const items = sqlite.prepare('SELECT * FROM landing_items ORDER BY section_id, sort_order, id').all();
        return Object.fromEntries(sections.map((row) => [row.section_key, mapSectionPublic(row, items.filter((item) => item.section_id === row.id), lang)]));
    };
    return { read, old, allBytes: Buffer.byteLength(JSON.stringify(sqlite.prepare('SELECT * FROM landing_items').all())) };
}

test.beforeEach(() => service.invalidateLandingCache());

test('kết quả công khai giống hệt khi đọc cả nội dung, nhưng không kéo nội dung bài ra khỏi DB', async () => {
    const { read, old, allBytes } = openDb();
    for (const lang of ['vi', 'en']) {
        const content = await service.getPublicLanding(lang);
        assert.deepEqual(content.sections, old(lang));
        assert.deepEqual(content.sections.news.items.map((item) => item.has_content), [true, true, true, true, false, false]);
    }
    assert.equal(read.queries.length, 4);
    assert.ok(allBytes > 3 * ARTICLE.length);
    assert.ok(read.bytes < 8000, String(read.bytes));
});

test('trang quản trị vẫn nhận đủ nội dung bài', async () => {
    openDb();
    const { sections } = await service.getAdminLanding();
    assert.equal(sections[0].items.find((item) => item.title_vi === 'Bài 2').content_vi, ARTICLE);
});

test('DB chưa có cột content_*: đọc lại bằng SELECT *, không lỗi', async () => {
    const { read, old } = openDb({ withContent: false });
    const content = await service.getPublicLanding('vi');
    assert.deepEqual(content.sections, old('vi'));
    assert.equal(read.queries.length, 3);
});
