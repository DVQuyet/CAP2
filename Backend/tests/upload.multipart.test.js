require('./setup.env');
const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cap2-upload-'));
process.env.JWT_SECRET ||= 'test-secret';
let base, server, mock, fail, recording;
const wav = Buffer.from('524946462400000057415645666d7420', 'hex');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const files = () => fs.readdirSync(path.join(root, 'recordings'));

function voiceRouter() {
    const name = require.resolve('../../voice/backend/backendRoutes');
    const cached = require.cache[name];
    const previous = process.env.VOICE_STORAGE_ROOT;
    process.env.VOICE_STORAGE_ROOT = root;
    process.env.VOICE_SCHEDULED_JOB_DISABLED = 'true';
    delete require.cache[name];
    try { return require(name); } finally {
        if (cached) require.cache[name] = cached;
        else delete require.cache[name];
        if (previous) process.env.VOICE_STORAGE_ROOT = previous;
        else delete process.env.VOICE_STORAGE_ROOT;
    }
}

const headers = { authorization: 'Bearer ' + jwt.sign({ id: 41 }, process.env.JWT_SECRET) };
function send(url, field, name, bytes, type, count = 1, duration = '1') {
    const body = new FormData();
    body.append('duration_seconds', duration);
    for (let i = 0; i < count; i++) body.append(field, new Blob([bytes], { type }), name);
    return fetch(base + url, { method: 'POST', headers, body });
}
const audio = (...args) => send('/voice/recordings', 'audio', ...args);

test.describe('upload multipart', () => {
    setup();
    checkAccess();
    checkUploads();
});

function setup() {
    test.before(async () => {
        const app = express();
        app.use('/voice', voiceRouter());
        server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
        base = 'http://127.0.0.1:' + server.address().port;
    });
    test.after(async () => {
        await new Promise(resolve => server.close(resolve));
        fs.rmSync(root, { recursive: true, force: true });
    });
    test.beforeEach(() => {
        invalidateAccountCache();
        fail = false;
        mock = createMockDb((sql, params) => {
            if (/FROM accounts WHERE/.test(sql)) return [[{ id: params[0], role_id: 3, status: 'active' }]];
            if (/FROM recordings WHERE/.test(sql)) return [[recording]];
            if (/INSERT INTO recordings/.test(sql)) {
                if (fail) throw new Error('mock DB failure');
                recording = { account_id: params[0], storage_path: params[5], mime_type: params[6] };
                return [{ insertId: 1 }];
            }
            return [[]];
        });
    });
}

function checkAccess() {
    test('đuôi lưu trên đĩa lấy từ định dạng đã kiểm, không dùng tên gốc', async () => {
        const res = await audio('ban-ghi.oga', Buffer.from('4f6767530002', 'hex'), 'audio/ogg');
        assert.equal(res.status, 201);
        assert.match(recording.storage_path, /^recordings\/[\da-f-]+\.ogg$/);
    });
    test('ghi âm giả bị từ chối và không có file thừa', async () => {
        const before = files();
        for (const [name, bytes] of [['fake.wav', '<svg>'], ['fake.html', wav], ['fake.wav', png]]) {
            const res = await audio(name, bytes, 'audio/wav');
            assert.equal(res.status, 400);
            assert.deepEqual(files(), before);
        }
        assert.equal(mock.find(/INSERT INTO recordings/).length, 0);
    });
    test('ghi âm lỗi thời lượng, multipart hay DB đều dọn file', async () => {
        const before = files();
        assert.equal((await audio('a.wav', wav, 'audio/wav', 1, '999999')).status, 400);
        const many = await audio('a.wav', wav, 'audio/wav', 2);
        assert.equal(many.status, 400);
        assert.doesNotMatch((await many.json()).message, /Too many|Unexpected|Error:/);
        fail = true;
        assert.equal((await audio('a.wav', wav, 'audio/wav')).status, 500);
        assert.deepEqual(files(), before);
    });
    test('ghi âm sinh tên riêng, xác thực lại MIME khi phát và chặn đường dẫn sai', async () => {
        const res = await audio('orig.wav', wav, 'audio/mpeg');
        assert.equal(res.status, 201);
        assert.match(recording.storage_path, /^recordings\/[\da-f-]+\.wav$/);
        assert.equal(recording.mime_type, 'audio/wav');
        const get = () => fetch(base + '/voice/recordings/1/audio', { headers });
        recording.mime_type = 'text/html';
        const ok = await get();
        assert.equal(ok.headers.get('content-type'), 'audio/wav');
        assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
        recording.clan_id = 99;
        assert.equal((await get()).status, 200, 'người ghi vẫn nghe được bản của mình sau khi chuyển họ');
        recording.account_id = 42;
        assert.equal((await get()).status, 403, 'thành viên khác không nghe được');
        recording.account_id = 41;
        recording.clan_id = null;
        for (const bad of [path.join(root, recording.storage_path), 'recordings/../' + recording.storage_path,
            recording.storage_path.replace('/', '\\'), 'recordings/a\0.wav']) {
            recording.storage_path = bad;
            assert.equal((await get()).status, 404);
        }
    });
}

function avatarForm(field, bytes, name) {
    const body = new FormData();
    body.append('usage_type', 'avatar');
    body.append(field, new Blob([bytes]), name);
    return body;
}

function checkUploads() {
    test('cả hai trường media kiểm kích thước, số lượng và chữ ký trước handler', async () => {
        const { receiveMedia } = require('../src/middleware/upload');
        const app = express();
        for (const field of ['image', 'file']) {
            app.post('/' + field, (req, res, next) => { req.user = { id: 41 }; next(); },
                receiveMedia(field, 96), (req, res) => res.json({ mime: req.file.mimetype, name: req.file.originalname }));
        }
        const s = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
        const old = base;
        base = 'http://127.0.0.1:' + s.address().port;
        try {
            for (const field of ['image', 'file']) {
                const post = (...args) => send('/' + field, field, ...args);
                for (const [bytes, count, code] of [[Buffer.alloc(97), 1, 413], [png, 2, 400], ['<html>', 1, 400]]) {
                    const response = await post('a.png', bytes, 'image/png', count);
                    assert.equal(response.status, code);
                    const data = await response.json();
                    assert.deepEqual(Object.keys(data).sort(), code === 413 ? ['code', 'limit_bytes', 'message', 'success'] : ['message', 'success']);
                    assert.match(data.message, /[^\x00-\x7f]/);
                }
                const avatar = await fetch(base + '/' + field, { method: 'POST', body: avatarForm(field, wav, 'a.wav') });
                assert.equal(avatar.status, 400, 'ảnh đại diện phải là ảnh');
                const ok = await post('a.png', png, 'text/html');
                assert.deepEqual(await ok.json(), { mime: 'image/png', name: 'a.png' });
                const named = async (name) => (await (await post(name, png, 'image/png')).json()).name;
                assert.equal(await named('Ảnh giỗ cụ.png'), 'Ảnh giỗ cụ.png', 'giữ đúng chữ có dấu');
                const long = await named('ệ'.repeat(300) + '.png');
                assert.ok(long.length === 255 && long.endsWith('ệ.png'), 'tên dài cắt vừa cột, giữ đuôi');
            }
        } finally {
            base = old;
            await new Promise(resolve => s.close(resolve));
        }
    });
}
