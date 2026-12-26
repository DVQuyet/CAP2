require('./setup.env');
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const { uploadRateLimit } = require('../src/middleware/authRateLimit');
const { signMediaToken } = require('../src/config/jwt');
const { resolveLocalUploadPath, isAllowedPostMediaMimeType } = require('../src/shared/utils/media');
const { buildContentDisposition } = require('../src/shared/utils/contentDisposition');
const media = require('../src/modules/media/media.routes');
const manager = require('../src/modules/manager/manager.routes');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const key = 'a'.repeat(32);
let server, base, file, published, mock;

const read = (query = '', headers) => fetch(base + '/api/media/7' + query, { headers });
const login = id => ({ authorization: 'Bearer ' + jwt.sign({ id }, process.env.JWT_SECRET) });
const token = id => '?token=' + signMediaToken(id);

test.describe('upload security', () => {
    setup();
    checkAccess();
    checkUploads();
    checkDisk();
});

function setup() {
    test.before(async () => {
        const app = express();
        app.use('/api/media', media);
        app.use('/manager', manager);
        server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
        base = 'http://127.0.0.1:' + server.address().port;
    });
    test.after(() => new Promise(resolve => server.close(resolve)));
    test.beforeEach(() => {
        invalidateAccountCache();
        published = false;
        file = { id: 7, original_filename: 'Ảnh.png', mime_type: 'image/png', image_data: png,
            owner_account_id: 21, clan_id: 9, usage_type: 'post_image', access_key: key };
        mock = createMockDb((sql, params) => {
            if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'access_key' }]];
            if (/FROM accounts WHERE/.test(sql)) return [[{ id: params[0], role_id: params[0] === 1 ? 1 : 2, status: 'active' }]];
            if (/FROM accounts a/.test(sql)) return [params[0] === 22 ? [{ person_id: 5, person_clan: 9, account_clan: 9 }] : []];
            if (/FROM media_files/.test(sql)) return [[file]];
            if (/FROM landing_sections/.test(sql)) return [published ? [{ image_url: '/api/media/7?k=' + key },
                { image_url: '/uploads/a.png' }, { image_url: '/uploads/fake.png' }] : []];
            return [[]];
        });
    });
}

function checkDisk() {
    test('uploads: chỉ ảnh đã công bố được đọc ẩn danh, không phục vụ ảnh giả hay file họ khác', async t => {
        const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cap2-disk-'));
        t.after(() => fs.rmSync(root, { recursive: true, force: true }));
        const dir = path.join(root, 'uploads');
        fs.mkdirSync(dir);
        fs.writeFileSync(path.join(dir, 'a.png'), png);
        fs.writeFileSync(path.join(dir, 'fake.png'), '<html>');
        fs.writeFileSync(path.join(dir, 'private.pdf'), '%PDF-1.7\n');
        const app = express();
        app.use('/uploads', require('../src/middleware/serveUpload')(root));
        const s = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
        t.after(() => new Promise(resolve => s.close(resolve)));
        const get = (name, headers) => fetch('http://127.0.0.1:' + s.address().port + '/uploads/' + name, { headers });
        assert.equal((await get('a.png')).status, 404);
        assert.equal((await get('private.pdf', login(23))).status, 404);
        published = true;
        assert.equal((await get('fake.png')).status, 404);
        const ok = await get('a.png');
        assert.equal(ok.status, 200);
        assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
        assert.deepEqual(Buffer.from(await ok.arrayBuffer()), png);
        const pdf = await get('private.pdf', login(1));
        assert.match(pdf.headers.get('content-disposition'), /^attachment;/);
        assert.equal(pdf.headers.get('content-type'), 'application/pdf');
        await pdf.arrayBuffer();
        for (const bad of ['%2e%2e%2fa.png', '%5cprivate.pdf', 'a.png%00', '%zz']) {
            assert.equal((await get(bad, login(1))).status, 404);
        }
    });
}

function checkAccess() {
    test('media riêng: khóa file không thay cho đăng nhập hoặc quyền của dòng họ', async () => {
        assert.equal((await read('?k=' + key)).status, 404);
        assert.equal((await read('?k=' + key, login(23))).status, 404);
        assert.equal((await read(token(23) + '&k=' + key)).status, 404);
        assert.equal((await read(token(22))).status, 200);
        assert.equal((await read('', login(22))).status, 200);
        assert.equal((await read('', { authorization: 'Bearer ' + signMediaToken(22) })).status, 404);
    });

    test('media cũ và media không có clan vẫn riêng tư', async () => {
        file.access_key = null;
        assert.equal((await read()).status, 404);
        assert.equal((await read(token(23))).status, 404);
        file.clan_id = null;
        assert.equal((await read(token(23))).status, 404);
        assert.equal((await read(token(21))).status, 200);
    });

    test('ảnh đã công bố trên trang chủ xem được đến khi gỡ', async () => {
        published = true;
        assert.equal((await read('?k=' + key)).status, 200);
        published = false;
        assert.equal((await read('?k=' + key)).status, 404);
    });

    test('không phát MIME cũ do client khai, chỉ trình duyệt người xem được giữ bản sao', async () => {
        file.mime_type = 'text/html';
        const res = await read(token(22));
        assert.equal(res.headers.get('content-type'), 'image/png');
        assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
        assert.match(res.headers.get('cache-control'), /^private, max-age=\d+$/);
        assert.match(res.headers.get('content-disposition'), /^inline;.*filename\*/);
    });
    test('PDF và dữ liệu cũ giả ảnh chỉ được tải xuống', async () => {
        for (const [name, bytes, mime] of [['a.pdf', '%PDF-1.7\n', 'application/pdf'],
            ['a.png', '<svg onload="alert(1)">', 'application/octet-stream'], [null, 'text', 'application/octet-stream']]) {
            file.original_filename = name;
            file.image_data = Buffer.from(bytes);
            const res = await read(token(22));
            assert.match(res.headers.get('content-disposition') || '', /^attachment;/);
            assert.equal(res.headers.get('content-type'), mime);
        }
    });
    test('tên tải xuống không chứa dấu phân cách hay xuống dòng', () => {
        assert.doesNotMatch(buildContentDisposition('attachment', 'a\\b/c\r\n.pdf'), /\\|%5C|\r|\n/);
    });
    test('đường dẫn cũ chỉ nhận đường dẫn con hợp lệ', () => {
        for (const name of ['a\\b.jpg', 'a%5Cb.jpg', '/etc/passwd', 'C:/a.jpg', '//host/a', 'uploads//a',
            '/uploads/%2Fa', '/uploads/a%00b', '/uploads/%zz', '../uploads/a', 'https://host/../uploads/a',
            '/uploads/%2e%2e/a', '/uploads/a/../a', '/uploads/a.jpg:stream']) {
            assert.equal(resolveLocalUploadPath(name, __dirname), null, name);
        }
        assert.equal(resolveLocalUploadPath('https://host/uploads/a%20b.png?v=1', __dirname), path.join(__dirname, 'uploads', 'a b.png'));
    });
    test('không mở tĩnh toàn bộ uploads', () => {
        const source = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
        assert.doesNotMatch(source.match(/app.use\('\/uploads'.*/)?.[0] || '', /express\.static/);
    });
}

function checkUploads() {
    test('danh sách MIME không chấp nhận audio/video tùy ý', () => {
        for (const type of ['video/unknown', 'audio/unknown']) assert.equal(isAllowedPostMediaMimeType(type), false);
    });
    test('hạn mức theo tài khoản đứng trước nhận Excel và cả hai bước GEDCOM', () => {
        for (const url of ['/fund/import', '/tree/import.gedcom/preview', '/tree/import.gedcom/commit']) {
            const chain = manager.stack.find(l => l.route?.path === url).route.stack.map(l => l.handle);
            assert.ok(chain.indexOf(uploadRateLimit) > 0 && chain.indexOf(uploadRateLimit) < 3, url);
        }
    });
    test('Excel giả bị chặn trước xử lý dữ liệu', async () => {
        const body = new FormData();
        body.append('file', new Blob(['<html>']), 'file.xlsx');
        const res = await fetch(base + '/manager/fund/import', { method: 'POST', headers: login(22), body });
        assert.equal(res.status, 400);
        assert.equal(mock.find(/FROM accounts a|FROM people|FROM account_clans/).length, 0);
    });
    test('JWT không gắn tài khoản không được nhập file dù có tên vai trò', async () => {
        const headers = { authorization: 'Bearer ' + jwt.sign({ role_name: 'manager' }, process.env.JWT_SECRET) };
        for (const route of ['/fund/import', '/tree/import.gedcom/preview', '/tree/import.gedcom/commit']) {
            const res = await fetch(base + '/manager' + route, { method: 'POST', headers });
            assert.equal(res.status, 401, route);
        }
    });

    test('kiểm chữ ký và đuôi, nhận đúng từng định dạng', () => {
        const { uploadType, detectType } = require('../src/shared/utils/fileTypes');
        const samples = [
            ['png', png, 'image/png'], ['jpg', 'ffd8ffc0000b080001000101011100', 'image/jpeg'], ['gif', '474946383961010001000000002c00000000010001000002024401003b', 'image/gif'],
            ['webp', '52494646220000005745425056503820160000003001009d012a01000100', 'image/webp'],
            ['mp4', '000000186674797069736f6d0000000069736f6d6d703432', 'video/mp4'],
            ['mov', '0000001466747970717420200000000071742020', 'video/quicktime'],
            ['m4a', '00000014667479704d344120000000004d344120', 'audio/mp4'],
            ['webm', '1a45dfa3874282847765626d', 'video/webm'],
            ['wav', '524946462400000057415645666d7420', 'audio/wav'], ['ogg', '4f6767530002', 'audio/ogg'],
            ['mp3', '49443304000000000000', 'audio/mpeg'], ['aac', 'fff15080017ffc', 'audio/aac'],
            ['pdf', '255044462d312e370a', 'application/pdf'],
        ];
        for (const [ext, data, mime] of samples) {
            const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data, 'hex');
            assert.equal(detectType('a.' + ext, bytes), mime, ext);
            assert.equal(uploadType('a.' + ext, bytes), ext === 'pdf' ? null : mime, ext);
            for (const other of ['a.js', 'a.html', 'a.svg', 'a.jpg.html', 'a']) assert.equal(uploadType(other, bytes), null, other);
            for (const text of ['<svg>', '<html>', 'alert(1)', '']) assert.equal(uploadType('a.' + ext, Buffer.from(text)), null);
        }
        // Tên và nội dung khác nhóm thì từ chối; cùng nhóm thì lấy loại thật (ảnh lưu từ Zalo, Firefox ghi âm ra Ogg).
        assert.equal(uploadType('a.mp3', png), null);
        assert.equal(uploadType('a.png', Buffer.from('4f6767530002', 'hex')), null);
        assert.equal(uploadType('Ảnh 12:30.jpg', png), 'image/png');
        assert.equal(uploadType('recording.webm', Buffer.from('4f6767530002', 'hex')), 'audio/ogg');
        for (const brand of ['heic', 'avif', 'mif1']) {
            assert.equal(uploadType('a.mp4', Buffer.from('0000001466747970' + Buffer.from(brand).toString('hex') + '0000000000000000', 'hex')), null, brand);
        }
    });
}
