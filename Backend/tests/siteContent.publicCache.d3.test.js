const test = require('node:test');
const assert = require('node:assert/strict');
const { createLandingDb, service } = require('./helpers.siteContent');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { getPublicLanding, updateSection, getPublicNewsItem } = require('../src/modules/site-content/siteContent.controller');

test.beforeEach(t => {
    const db = require('../src/config/db');
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    t.mock.timers.enable({ apis: ['Date'], now: 1000 });
});

async function landing(lang) {
    const res = mockRes();
    await getPublicLanding({ query: { lang } }, res);
    return res;
}

test('cache riêng theo ngôn ngữ và hết hạn đúng mốc kể cả khi chưa có nội dung', async (t) => {
    const { state, mock } = createLandingDb();
    const first = await landing('EN-us');
    assert.equal(first.body.content, null);
    assert.equal(first.headers['Cache-Control'], 'public, max-age=30');
    state.sections.push({ id: 1, section_key: 'hero', is_visible: 1, title_vi: 'Đầu trang', title_en: 'Welcome' });
    assert.equal((await landing()).body.content.sections.hero.title, 'Đầu trang');
    t.mock.timers.tick(service.CACHE_TTL_MS - 1);
    assert.equal((await landing('en')).body.content, null);
    t.mock.timers.tick(1);
    assert.equal((await landing('en')).body.content.sections.hero.title, 'Welcome');
    assert.equal(mock.find(/SELECT \* FROM landing_sections/).length, 3);
});

test('admin sửa tiêu đề làm mới cả hai bản đang lưu null', async () => {
    createLandingDb();
    await landing('vi');
    await landing('en');
    const res = mockRes();
    await updateSection({ user: { id: 1 }, params: { key: 'hero' },
        body: { title_vi: 'Gia phả', title_en: 'Family tree' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal((await landing('vi')).body.content.sections.hero.title, 'Gia phả');
    assert.equal((await landing('en')).body.content.sections.hero.title, 'Family tree');
});

test('DB lỗi tạm thời trả mặc định và không lưu kết quả lỗi', async (t) => {
    t.mock.method(console, 'error', () => {});
    createMockDb(() => { throw new Error('db down'); });
    const failed = await landing('vi');
    assert.equal(failed.statusCode, 200);
    assert.equal(failed.body.content, null);
    assert.equal(failed.headers['Cache-Control'], undefined);
    const { state } = createLandingDb();
    state.sections.push({ id: 1, section_key: 'hero', is_visible: 1, title_vi: 'Khôi phục' });
    assert.equal((await landing('vi')).body.content.sections.hero.title, 'Khôi phục');
});

test('lỗi đọc mục cha của bài tin trả 500, không phát nội dung hay cache công khai', async (t) => {
    t.mock.method(console, 'error', () => {});
    createMockDb(sql => {
        if (/FROM landing_items/.test(sql)) return [[{ section_id: 4, is_visible: 1, content_vi: 'Nội bộ' }]];
        throw new Error('db down');
    });
    const res = mockRes();
    await getPublicNewsItem({ query: {}, params: { id: 7 } }, res);
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { success: false, message: 'Không thể tải bài viết' });
    assert.equal(res.headers['Cache-Control'], undefined);
});
