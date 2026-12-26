// /api/media: hỏi lại bằng ETag (304) và HEAD không kéo cả tệp ra khỏi DB, tiêu đề vẫn giống hệt lượt gửi cả tệp.
require('./setup.env');
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');

const hex = (value) => Buffer.from(value, 'hex');
const FILES = {
    7: { name: 'ảnh cụ.jpg', bytes: Buffer.concat([hex('ffd8ffe0'), Buffer.alloc(200000, 7)]) },
    8: { name: 'a.mp4', bytes: Buffer.concat([hex('000000186674797069736f6d0000000069736f6d6d703432'), Buffer.alloc(200000, 7)]) },
    9: { name: 'la.bin', bytes: Buffer.alloc(200000, 1) },
    // Tên codec nằm sau 4 KB: vẫn phải nhận ra tệp chỉ có tiếng khi gửi cả tệp.
    10: { name: 'a.webm', bytes: Buffer.concat([hex('1a45dfa34282847765626d'), Buffer.alloc(9000), Buffer.from('A_OPUS'), Buffer.alloc(190000)]) },
};
let server, mock, landing, contentBytes;

// Dùng http thay fetch: fetch tự thêm Cache-Control: no-cache khi có If-None-Match nên không bao giờ nhận 304.
const read = (id, { method = 'GET', user = 21, ...headers } = {}) => new Promise((resolve, reject) => {
    const auth = user && { authorization: `Bearer ${jwt.sign({ id: user }, process.env.JWT_SECRET)}` };
    contentBytes = 0;
    http.request({ port: server.address().port, host: '127.0.0.1', path: `/api/media/${id}`, method, headers: { ...headers, ...auth } }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk)).on('end', () => {
            const { date, connection, 'keep-alive': _keep, ...sent } = res.headers;
            resolve({ status: res.statusCode, headers: sent, body: Buffer.concat(chunks), contentBytes });
        });
    }).on('error', reject).end();
});

test.before(async () => {
    const app = express();
    app.use('/api/media', require('../src/modules/media/media.routes'));
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
});
test.after(() => new Promise((resolve) => server.close(resolve)));
test.beforeEach(() => {
    invalidateAccountCache();
    landing = [];
    const send = (bytes) => { contentBytes += bytes.length; return bytes; };
    mock = createMockDb((sql, params) => {
        if (/FROM accounts WHERE/.test(sql)) return [[{ id: params[0], role_id: 3, status: 'active' }]];
        if (/FROM landing_sections/.test(sql)) return [landing];
        if (!/FROM media_files/.test(sql)) return [[]];
        const file = FILES[params.at(-1)];
        if (!file) return [[]];
        if (/AS head/.test(sql)) return [[{ original_filename: file.name, size: file.bytes.length, head: send(file.bytes.subarray(0, params[0])) }]];
        if (/AS part/.test(sql)) return [[{ part: send(file.bytes.subarray(params[0] - 1, params[0] - 1 + params[1])) }]];
        if (/image_data/.test(sql)) return [[{ original_filename: file.name, image_data: send(file.bytes) }]];
        return [[{ owner_account_id: 21, clan_id: 9, usage_type: 'other', original_filename: file.name }]];
    });
});

const without = (headers, ...names) => Object.fromEntries(Object.entries(headers).filter(([name]) => !names.includes(name)));

test('304: đúng tiêu đề của lượt gửi cả tệp, chỉ đọc 4 KB đầu', async () => {
    for (const id of [7, 8, 9, 10]) {
        const full = await read(id);
        assert.equal(full.status, 200);
        assert.deepEqual(full.body, FILES[id].bytes);
        assert.equal(full.contentBytes, FILES[id].bytes.length);
        for (const method of ['GET', 'HEAD']) {
            const again = await read(id, { method, 'if-none-match': full.headers.etag });
            assert.equal(again.status, 304, `${method} ${id}`);
            assert.deepEqual(again.headers, without(full.headers, 'content-type', 'content-length'));
            assert.equal(again.body.length, 0);
            assert.equal(again.contentBytes, 4096);
        }
    }
});

test('HEAD: cùng tiêu đề với GET, kể cả kèm Range, chỉ đọc 64 KB đầu', async () => {
    for (const id of [7, 8, 9, 10]) {
        const full = await read(id);
        for (const extra of [{}, { range: 'bytes=0-1' }]) {
            const head = await read(id, { method: 'HEAD', ...extra });
            assert.equal(head.status, 200);
            assert.deepEqual(head.headers, full.headers);
            assert.equal(head.body.length, 0);
            assert.equal(head.contentBytes, 65536);
        }
    }
});

test('ETag khác bản hoặc bấm tải lại (no-cache): vẫn gửi cả tệp, đúng loại', async () => {
    for (const id of [7, 10]) {
        const full = await read(id);
        for (const extra of [{ 'if-none-match': '"khac"' }, { 'if-none-match': full.headers.etag, 'cache-control': 'no-cache' }]) {
            const again = await read(id, extra);
            assert.equal(again.status, 200);
            assert.deepEqual(again.headers, full.headers);
            assert.deepEqual(again.body, FILES[id].bytes);
        }
    }
});

test('không có quyền: có ETag đúng vẫn là 404 và không đọc nội dung', async () => {
    const { headers: { etag } } = await read(7);
    mock.calls.length = 0;
    for (const user of [null, 23]) {
        for (const method of ['GET', 'HEAD']) {
            const res = await read(7, { method, user, 'if-none-match': etag });
            assert.equal(res.status, 404);
            assert.equal(res.headers.etag === etag, false);
            assert.equal(res.contentBytes, 0);
        }
    }
    assert.equal(mock.find(/image_data/).length, 0);
});

test('khách xem ảnh đang hiện trên trang chủ: 304 với ảnh, 404 với tệp không phải ảnh', async () => {
    landing = [{ image_url: '/api/media/7' }, { image_url: '/api/media/8' }];
    const image = await read(7, { user: null });
    assert.equal(image.status, 200);
    assert.equal((await read(7, { user: null, 'if-none-match': image.headers.etag })).status, 304);
    const etag = `"media-8-${FILES[8].bytes.length}"`;
    assert.equal((await read(8, { user: null })).status, 404);
    const video = await read(8, { user: null, 'if-none-match': etag });
    assert.equal(video.status, 404);
    assert.equal(video.headers.etag === etag, false);
});
