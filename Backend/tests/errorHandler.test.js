require('./setup.env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mockRes } = require('./helpers.mockDb');
const { errorHandler } = require('../src/middleware/errorHandler');
const { corsOrigin } = require('../src/config/cors');

const run = (error, res = mockRes()) => {
    let forwarded = null;
    errorHandler(error, {}, res, (value) => { forwarded = value; });
    return { status: res.statusCode, body: res.body, forwarded };
};
const failure = (message, extra) => Object.assign(new Error(message), extra);

test('lỗi nghiệp vụ 4xx giữ câu của ứng dụng', () => {
    const { status, body } = run(failure('Không tìm thấy hồ sơ', { status: 404 }));
    assert.equal(status, 404);
    assert.deepEqual(body, { success: false, message: 'Không tìm thấy hồ sơ' });
});

test('lỗi của Express/body-parser đổi thành câu tiếng Việt chung', () => {
    assert.deepEqual(run(failure('Unexpected token } in JSON', { status: 400, expose: true, type: 'entity.parse.failed' })).body.message,
        'Dữ liệu gửi lên không đúng định dạng JSON.');
    assert.equal(run(failure('request entity too large', { status: 413, expose: true, type: 'entity.too.large' })).status, 413);
    assert.equal(run(failure('unsupported charset', { status: 415, expose: true })).body.message, 'Yêu cầu không hợp lệ');
    assert.equal(run(Object.assign(new URIError("Failed to decode param '%'"), { status: 400 })).body.message, 'Yêu cầu không hợp lệ');
});

test('lỗi máy chủ, status lạ và giá trị không phải Error đều trả câu chung', (t) => {
    t.mock.method(console, 'error', () => {});
    for (const error of [failure("Unknown column 'x'"), failure('nội bộ', { status: 502 }), failure('lạ', { status: 200 }), 'chuỗi', null]) {
        const { status, body } = run(error);
        assert.ok(status >= 500);
        assert.deepEqual(body, { success: false, message: 'Lỗi hệ thống, vui lòng thử lại.' });
    }
});

test('đã gửi header thì chuyển lỗi cho Express', () => {
    const error = failure('muộn');
    assert.equal(run(error, { ...mockRes(), headersSent: true }).forwarded, error);
});

test('CORS: origin trong danh sách hoặc không có origin thì qua, origin lạ trả 403', () => {
    const check = corsOrigin(['https://a.vn']);
    const ask = (origin) => { let out; check(origin, (error, ok) => { out = { error, ok }; }); return out; };
    assert.equal(ask('https://a.vn').ok, true);
    assert.equal(ask(undefined).ok, true);
    const { error } = ask('https://b.vn');
    assert.deepEqual(run(error), { status: 403, forwarded: null,
        body: { success: false, code: 'CORS_FORBIDDEN', message: 'Nguồn truy cập này không được phép gọi máy chủ.' } });
});

test('server.js gắn header bảo mật trước CORS để phản hồi từ chối cũng có header', () => {
    const source = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
    assert.ok(source.indexOf('app.use(securityHeaders)') < source.indexOf('app.use(cors('));
    assert.ok(source.includes('app.use(errorHandler)'));
});
