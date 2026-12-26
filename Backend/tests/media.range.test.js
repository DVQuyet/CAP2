// /api/media: tải theo đoạn (iPhone/Safari cần để phát video, ghi âm), vẫn qua đúng kiểm tra quyền; giới hạn tải lên.
require('./setup.env');
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const { UPLOAD_LIMITS, readLimits, limitFor, formatLimit, tooLargeBody } = require('../src/config/uploadLimits');

const MB = 1024 * 1024;
const video = Buffer.concat([Buffer.from('000000186674797069736f6d0000000069736f6d6d703432', 'hex'), Buffer.alloc(100000, 7)]);
let server, base, mock;
const read = (headers = {}, id = 21, method = 'GET') => fetch(`${base}/api/media/7`, {
    method, headers: { ...headers, ...(id && { authorization: 'Bearer ' + jwt.sign({ id }, process.env.JWT_SECRET) }) },
});
const bytes = async (res) => Buffer.from(await res.arrayBuffer());

test.before(async () => {
    const app = express();
    app.use('/api/media', require('../src/modules/media/media.routes'));
    server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));
test.beforeEach(() => {
    invalidateAccountCache();
    mock = createMockDb((sql, params) => {
        if (/FROM accounts WHERE/.test(sql)) return [[{ id: params[0], role_id: 3, status: 'active' }]];
        if (/AS part FROM media_files/.test(sql)) return [[{ part: video.subarray(params[0] - 1, params[0] - 1 + params[1]) }]];
        if (/AS head FROM media_files/.test(sql)) return [[{ original_filename: 'a.mp4', size: video.length, head: video.subarray(0, 65536) }]];
        if (/image_data FROM media_files/.test(sql)) return [[{ original_filename: 'a.mp4', image_data: video }]];
        if (/FROM media_files/.test(sql)) return [[{ owner_account_id: 21, clan_id: 9, usage_type: 'other', original_filename: 'a.mp4' }]];
        return [[]];
    });
});

test('không xin đoạn: 200 kèm Accept-Ranges và ETag; có ETag thì 304', async () => {
    const res = await read();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('accept-ranges'), 'bytes');
    assert.deepEqual(await bytes(res), video);
    assert.equal((await read({ 'if-none-match': res.headers.get('etag'), 'cache-control': 'max-age=0' })).status, 304);
});

test('một đoạn: 206 đúng byte, đúng Content-Range, chỉ đọc đoạn đó từ DB', async () => {
    const size = video.length;
    for (const [range, start, end] of [['bytes=0-1', 0, 1], ['bytes=70000-', 70000, size - 1], ['bytes=-5', size - 5, size - 1],
        ['bytes=99999-99999999', 99999, size - 1]]) {
        const res = await read({ range });
        assert.equal(res.status, 206, range);
        assert.equal(res.headers.get('content-range'), `bytes ${start}-${end}/${size}`);
        assert.equal(res.headers.get('content-length'), String(end - start + 1));
        assert.equal(res.headers.get('content-type'), 'video/mp4');
        assert.match(res.headers.get('cache-control'), /^private/);
        assert.deepEqual(await bytes(res), video.subarray(start, end + 1));
    }
    assert.equal(mock.find(/^SELECT original_filename, image_data/).length, 0);
});

test('đoạn ngoài tệp: 416; cú pháp lạ, nhiều đoạn, If-Range khác bản, HEAD: cả tệp', async () => {
    const bad = await read({ range: `bytes=${video.length}-` });
    assert.equal(bad.status, 416);
    assert.equal(bad.headers.get('content-range'), `bytes */${video.length}`);
    assert.equal((await bytes(bad)).length, 0);
    assert.equal((await read({ range: 'bytes=-0' })).status, 416);
    for (const headers of [{ range: 'bytes=abc' }, { range: 'items=0-1' }, { range: 'bytes=-' }, { range: 'bytes=9-2' }, { range: 'bytes=0-1,5-6' }, { range: 'bytes=0-1', 'if-range': '"khac"' }]) {
        const res = await read(headers);
        assert.equal(res.status, 200, JSON.stringify(headers));
        assert.deepEqual(await bytes(res), video);
    }
    const etag = (await read()).headers.get('etag');
    assert.equal((await read({ range: 'bytes=0-1', 'if-range': etag })).status, 206);
    const head = await read({ range: 'bytes=0-1' }, 21, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(video.length));
});

test('Range không mở được tệp của người khác và không đọc nội dung khi chưa có quyền', async () => {
    for (const id of [null, 23]) {
        const res = await read({ range: 'bytes=0-1' }, id);
        assert.equal(res.status, 404);
        assert.equal(res.headers.get('content-range'), null);
    }
    assert.equal(mock.find(/image_data/).length, 0);
});

test('ảnh bài viết: cùng họ chưa đủ, thành viên phải thấy bài đang dùng ảnh theo luật duyệt bài', async () => {
    const { canRead } = require('../src/shared/utils/mediaAccess');
    let rows = [];
    const db = createMockDb((sql) => {
        if (/FROM accounts a/.test(sql)) return [[{ person_id: 5, clan_id: 9 }]];
        return [/FROM posts/.test(sql) ? rows : []];
    });
    for (const usage of ['post_image', 'other']) {
        const file = { owner_account_id: 21, clan_id: 9, usage_type: usage };
        rows = [];
        assert.equal(await canRead({ id: 40, role_id: 3 }, { mediaId: 7 }, file), false, usage);
        assert.equal(await canRead({ id: 41, role_id: 2 }, { mediaId: 7 }, file), true, 'quản lý');
        rows = [{ image_media_id: 7 }];
        assert.equal(await canRead({ id: 40, role_id: 3 }, { mediaId: 7 }, file), true);
    }
    const query = db.find(/FROM posts/)[0];
    assert.match(query.sql, /\(r\.status = 'approved' OR r\.author_id = \?\)$/);
    assert.equal(query.params.at(-1), 40);
    assert.match(db.find(/FROM family_memories r WHERE r\.clan_id IN/)[0].sql, /r\.visibility = 'selected' AND EXISTS \(/, 'danh sách người đọc cũ không mở được kỷ niệm riêng tư');
    assert.equal(await canRead({ id: 40, role_id: 3 }, { mediaId: 7 }, { owner_account_id: 21, clan_id: 9, usage_type: 'avatar' }), true);
});

test('giới hạn: một nguồn, không vượt mức DB nhận, biến môi trường 50 MB cũ bị hạ', async () => {
    const res = await fetch(`${base}/api/media/limits`);
    assert.deepEqual((await res.json()).limits, { ...UPLOAD_LIMITS });
    const limits = readLimits({ MAX_POST_MEDIA_UPLOAD_BYTES: String(50 * MB), MAX_IMAGE_UPLOAD_BYTES: 'abc' });
    const most = Math.ceil(5.9 * MB);
    assert.deepEqual([limits.image, limits.video, limits.audio, limits.file, limits.avatar], [most, most, most, most, 5 * MB]);
    assert.ok(most < 6290526, 'mức đo được trên TiDB');
    assert.equal(readLimits({ MAX_POST_MEDIA_UPLOAD_BYTES: '1000' }).video, 1000);
    assert.equal(readLimits({ MEDIA_DB_MAX_BYTES: String(20 * MB) }).video, 20 * MB);
    assert.equal(limitFor('image/png', 'pending_avatar', limits), limits.avatar);
    assert.equal(limitFor('video/mp4', 'other', { ...limits, video: 5 }), 5);
    assert.equal(formatLimit(most), '5,9 MB');
    assert.equal(formatLimit(6 * MB - 1), '5,9 MB', 'làm tròn xuống')
    assert.match(tooLargeBody(5 * MB).message, /tối đa 5 MB/);
});
