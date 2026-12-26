// Giới hạn công bố ở /api/media/limits phải đúng với giới hạn thật áp lên từng loại tệp, kể cả khi media đặt thấp hơn ảnh đại diện.
process.env.MAX_POST_MEDIA_UPLOAD_BYTES = '1000';
process.env.MAX_IMAGE_UPLOAD_BYTES = '3000';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { UPLOAD_LIMITS, RECEIVE_LIMIT, readLimits, receiveLimit } = require('../src/config/uploadLimits');
const { receiveMedia } = require('../src/middleware/upload');

const png = (size) => {
    const head = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    return Buffer.concat([head, Buffer.alloc(size - head.length)]);
};

let server;
test.before(async () => {
    const app = express();
    app.post('/upload', (req, res, next) => { req.user = { id: 41 }; next(); }, receiveMedia('image', RECEIVE_LIMIT), (req, res) => res.json({ size: req.file.size }));
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
});
test.after(() => new Promise((resolve) => server.close(resolve)));

async function send(size, usage, { usageLast = false } = {}) {
    const body = new FormData();
    if (usage && !usageLast) body.append('usage_type', usage);
    body.append('image', new Blob([png(size)]), 'a.png');
    if (usage && usageLast) body.append('usage_type', usage);
    const res = await fetch(`http://127.0.0.1:${server.address().port}/upload`, { method: 'POST', body });
    return { status: res.status, ...(await res.json()) };
}

test('ảnh đại diện nhận tới đúng mức công bố cho ảnh đại diện', async () => {
    assert.deepEqual([UPLOAD_LIMITS.avatar, UPLOAD_LIMITS.image], [3000, 1000]);
    for (const usageLast of [false, true]) {
        assert.equal((await send(3000, 'avatar', { usageLast })).status, 200);
        assert.equal((await send(2000, 'pending_avatar', { usageLast })).status, 200);
    }
    const over = await send(3001, 'avatar');
    assert.deepEqual([over.status, over.limit_bytes], [413, 3000]);
});

test('loại khác vẫn dừng ở mức của mình, và câu báo lỗi nêu đúng mức đó dù tệp vượt cả mức nhận chung', async () => {
    assert.equal((await send(1000, 'post_image')).status, 200);
    for (const size of [1001, 2500, 3001, 9000]) {
        const over = await send(size, 'post_image');
        assert.deepEqual([over.status, over.limit_bytes], [413, 1000], String(size));
    }
    assert.equal((await send(9000)).limit_bytes, 1000);
});

test('mức nhận chung là mức lớn nhất của các loại; server.js dùng mức này cho đường có ảnh đại diện', () => {
    const MB = 1024 * 1024;
    assert.equal(receiveLimit(readLimits({})), Math.ceil(5.9 * MB));
    assert.equal(receiveLimit(readLimits({ MAX_POST_MEDIA_UPLOAD_BYTES: '1000' })), 5 * MB);
    const source = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
    assert.match(source, /'\/api\/upload', .*receiveMedia\('image', RECEIVE_LIMIT\)/);
    assert.match(source, /'\/api\/upload-memory-media', .*receiveMedia\('file', UPLOAD_LIMITS\.file\)/, 'kỷ niệm không có ảnh đại diện');
});
