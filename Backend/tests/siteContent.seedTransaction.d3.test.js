const test = require('node:test');
const assert = require('node:assert/strict');
const { createLandingDb } = require('./helpers.siteContent');
const { mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const { seed } = require('../src/modules/site-content/siteContent.controller');

async function prepare(t, options) {
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    const { mock, state } = createLandingDb(options);
    const conn = await db.getConnection();
    const release = t.mock.method(conn, 'release');
    const acquire = db.getConnection = t.mock.fn(async () => conn);
    const run = async (sections, overwrite = false) => {
        const res = mockRes();
        await seed({ user: { account_id: 9 }, body: { sections, overwrite } }, res);
        return res;
    };
    const steps = () => mock.find(/^(BEGIN|ROLLBACK|COMMIT)$/).map(c => c.sql);
    return { run, state, steps, release, acquire, conn };
}

const news = { section_key: 'news', title_vi: 'Bản tin', items: [{ title_vi: 'Tin mới' }] };

test('giữ phần đã sửa, nhập phần còn thiếu và ghi đúng tài khoản', async (t) => {
    const { run, state, steps, release } = await prepare(t);
    state.sections.push({ id: 8, section_key: 'hero', title_vi: 'Đã sửa' });
    const res = await run([{ section_key: 'hero', title_vi: 'Mới' }, news]);
    assert.deepEqual(res.body, { success: true, seeded: ['news'], skipped: ['hero'] });
    assert.equal(state.sections[0].title_vi, 'Đã sửa');
    assert.equal(state.sections[1].updated_by, 9);
    assert.equal(state.items[0].section_id, state.sections[1].id);
    assert.deepEqual(steps(), ['BEGIN', 'COMMIT']);
    assert.equal(release.mock.callCount(), 1);
});

test('mục cuối sai quy tắc thì chặn cả lô trước khi mượn kết nối', async (t) => {
    const { run, acquire, state } = await prepare(t);
    const res = await run([news, { section_key: 'guide', items: [{ content_vi: 'Không phải tin' }] }]);
    assert.equal(res.statusCode, 400);
    assert.equal(acquire.mock.callCount(), 0);
    assert.deepEqual(state.sections, []);
});

test('thiếu cột nội dung khi ghi đè phải rollback và trả kết nối', async (t) => {
    const { run, state, steps, release } = await prepare(t, { noContentColumn: true });
    state.sections.push({ id: 8, section_key: 'news' });
    const res = await run([{ ...news, items: [{ content_vi: 'Tin dài' }] }], true);
    assert.equal(res.statusCode, 503);
    assert.match(res.body.message, /site_content_more/);
    assert.deepEqual(steps(), ['BEGIN', 'ROLLBACK']);
    assert.equal(release.mock.callCount(), 1);
});

test('lỗi commit trả 500, rollback, không lọt thông tin nội bộ', async (t) => {
    const { run, conn, steps, release } = await prepare(t);
    t.mock.method(console, 'error', () => {});
    t.mock.method(conn, 'commit', async () => { throw new Error('private DB error'); });
    const res = await run([news]);
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { success: false, message: 'Không thể xử lý nội dung trang chủ' });
    assert.deepEqual(steps(), ['BEGIN', 'ROLLBACK']);
    assert.equal(release.mock.callCount(), 1);
});
