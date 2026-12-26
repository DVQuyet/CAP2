// Không gắn được file của người khác vào dữ liệu của mình (nếu không, quyền xem suy từ tham chiếu sẽ bị lợi dụng).
require('./setup.env');
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const guard = require('../src/middleware/mediaReferenceGuard');

const OWNER = 21;
const OUTSIDER = 23;
const bearer = (id) => ({ authorization: 'Bearer ' + jwt.sign({ id }, process.env.JWT_SECRET) });

async function run(body, { id = OUTSIDER, method = 'POST', headers = bearer(id) } = {}) {
    const req = { method, body, headers, query: {} };
    const res = mockRes();
    let passed = false;
    await guard(req, res, (error) => { assert.equal(error, undefined); passed = true; });
    return passed ? 'pass' : res.statusCode;
}

test.beforeEach(() => {
    invalidateAccountCache();
    createMockDb((sql, params) => {
        if (/FROM accounts WHERE/.test(sql)) return [[{ id: params[0], role_id: params[0] === 1 ? 1 : 3, status: params[0] === 30 ? 'pending' : 'active' }]];
        if (/FROM accounts a/.test(sql)) return [[{ person_id: params[0], person_clan: params[0] === OUTSIDER ? 8 : 9, account_clan: null }]];
        if (/FROM media_files/.test(sql)) return [params[0] === 7 ? [{ owner_account_id: OWNER, clan_id: 9, usage_type: 'avatar' }] : []];
        return [[]];
    });
});

test('chặn mọi cách viết id/URL của file người khác', async () => {
    for (const body of [{ avatar_media_id: 7 }, { image_media_id: '7' }, { media_id: [7] }, { avatar_media_id: [['7']] },
        { avatar_url: '/api/media/7?k=x' }, { image_url: 'https://khac.test/api/media/7' }, { media_url: ['/api/media/7'] },
        { pending_avatar_url: ' /api/media/7 ' }, { person: { avatar_media_id: 7 } }, { people: [{ avatar_url: '/api/media/7' }] },
        { evidence_media_id: 7 }, { avatar_media_id: 999 }]) {
        assert.equal(await run(body), 403, JSON.stringify(body));
    }
    assert.equal(await run({ avatar_media_id: 7 }, { id: 30 }), 403, 'tài khoản chờ duyệt');
});

test('người tải lên, người cùng họ, admin và dữ liệu không gắn file thì qua', async () => {
    assert.equal(await run({ avatar_media_id: 7 }, { id: OWNER }), 'pass');
    assert.equal(await run({ avatar_media_id: 7 }, { id: 25 }), 'pass');
    assert.equal(await run({ avatar_media_id: 7 }, { id: 1 }), 'pass');
    for (const body of [undefined, {}, { avatar_url: '', avatar_media_id: null }, { avatar_url: 'https://anh.test/uploads/a.png' },
        { avatar_url: 'data:image/png;base64,AA' }, { bio: '/api/media/7' }]) {
        assert.equal(await run(body), 'pass', JSON.stringify(body));
    }
    assert.equal(await run({ avatar_media_id: 7 }, { headers: {} }), 'pass', 'chưa đăng nhập: verifyToken của route trả lỗi');
});

test('URL ảnh/tệp chỉ nhận http(s), đường dẫn nội bộ và dữ liệu ảnh nhúng', async () => {
    for (const url of ['https://anh.test/a.png', '/api/media/7', 'uploads/a.png', 'data:image/png;base64,AA', '', null]) {
        assert.equal(await run({ media_url: url }, { id: OWNER }), 'pass', String(url));
    }
    for (const url of ['javascript:x', ' JavaScript:x', 'java\nscript:x', 'data:text/html,x', 'vbscript:x', 'file:///a', ['javascript:x']]) {
        assert.equal(await run({ media_url: url }), 400, JSON.stringify(url));
        assert.equal(await run({ people: [{ avatar_url: url }] }), 400);
    }
});

test('token xem ảnh không được lưu theo URL', async () => {
    for (const [url, saved] of [['/api/media/7?k=a&token=T', '/api/media/7?k=a'], ['/api/media/7?token=T&k=a', '/api/media/7?k=a'],
        ['/api/media/7?token=T', '/api/media/7'], ['/api/media/7?k=a&token=T&media=video', '/api/media/7?k=a&media=video'],
        ['https://anh.test/a.png?token=T', 'https://anh.test/a.png?token=T']]) {
        const body = { image_url: url };
        assert.equal(await run(body, { id: OWNER }), 'pass');
        assert.equal(body.image_url, saved);
    }
});
