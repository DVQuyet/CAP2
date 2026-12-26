const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const router = require('../src/modules/media/media.routes');
const repo = require('../src/modules/media/media.repository');

const read = router.stack.find(layer => layer.route?.path === '/:id').route.stack.at(-1).handle;
const bytes = Buffer.from('GIF89a-ảnh');
const row = { original_filename: 'Đầu trang.gif', image_data: bytes };

function setup(t, { url = '/api/media/9', data = row, fail = false } = {}) {
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    const mock = createMockDb(sql => {
        if (sql.includes('FROM landing_sections')) return [[{ image_url: url }]];
        if (fail) throw new Error('private detail');
        if (sql.includes('AS head')) return [[{ ...data, head: bytes, size: String(bytes.length) }]];
        if (sql.includes('AS part')) return [[]];
        if (sql.includes('image_data FROM media_files')) return [[data]];
        throw new Error('unexpected query');
    });
    const get = async (id = '9', headers = {}) => {
        const res = mockRes();
        res.setHeader = (key, value) => { res.headers[key] = value; };
        res.send = res.json;
        await read({ params: { id }, method: 'GET', headers, query: {}, get: () => 'site.test' }, res);
        return res;
    };
    return { get, mock };
}

test('ảnh trang chủ đúng host được trả theo loại và số byte thực', async t => {
    const { get } = setup(t, { url: 'https://site.test/api/media/9' });
    const res = await get();
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, bytes);
    assert.equal(res.headers['Content-Type'], 'image/gif');
    assert.equal(res.headers['Content-Length'], bytes.length);
    assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
});

test('ảnh ở host khác cùng ID không mở quyền đọc BLOB nội bộ', async t => {
    const { get, mock } = setup(t, { url: 'https://outside.invalid/api/media/9' });
    const res = await get();
    assert.equal(res.statusCode, 404);
    assert.equal(mock.find(/media_files/).length, 0);
});

test('đổi tên tài liệu thành ảnh không cho khách tải tài liệu từ trang chủ', async t => {
    const { get } = setup(t, { data: { ...row, image_data: Buffer.from('%PDF-1.7') } });
    const res = await get();
    assert.equal(res.statusCode, 404);
    assert.equal(res.body, 'Image not found');
    assert.equal(res.headers['Content-Disposition'], undefined);
});

test('id âm, lẻ hoặc mất độ chính xác bị từ chối trước mọi truy vấn', async t => {
    const { get, mock } = setup(t);
    for (const id of ['0', '-1', '1.1', '9007199254740992']) assert.equal((await get(id)).statusCode, 400);
    assert.equal(mock.calls.length, 0);
});

test('tệp biến mất sau khi đọc đầu tệp thì không gửi đoạn rỗng với mã 206', async t => {
    const { get, mock } = setup(t);
    const res = await get('9', { range: 'bytes=-2' });
    assert.equal(res.statusCode, 404);
    assert.deepEqual(mock.find(/AS part/).map(c => c.params), [[bytes.length - 1, 2, 9]]);
    assert.equal(res.headers['Content-Range'], undefined);
});

test('lỗi đọc nội dung sau khi cho phép không làm lộ lỗi DB', async t => {
    const { get } = setup(t, { fail: true });
    t.mock.method(console, 'error', () => {});
    const res = await get();
    assert.equal(res.statusCode, 500);
    assert.equal(res.body, 'Cannot load image');
});

test('đọc đầu tệp chuyển độ dài chuỗi sang số và không lấy cả nội dung', async t => {
    const { mock } = setup(t);
    assert.deepEqual(await repo.readHead(9), { name: row.original_filename, bytes, size: bytes.length });
    assert.equal(mock.calls.length, 1);
    assert.doesNotMatch(mock.calls[0].sql, /original_filename, image_data FROM/);
});
