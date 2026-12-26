// Giới hạn lượt tạo nội dung theo tài khoản: bài viết + kỷ niệm chung một hạn mức, bình luận và tin nhắn riêng.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const limits = require('../src/middleware/authRateLimit');
const { clearAllRateLimits } = require('../src/middleware/rateLimitCore');
const { mockRes } = require('./helpers.mockDb');
const { listRoutes } = require('./helpers.routeTable');

test.beforeEach(() => clearAllRateLimits());

const hit = (limiter, id) => {
    const res = mockRes();
    res.set = (name, value) => { res.headers[name] = value; return res; };
    let passed = false;
    limiter({ ip: '1.1.1.1', user: { id } }, res, () => { passed = true; });
    return { res, passed };
};

for (const [name, key, max, minutes] of [
    ['content-create', 'contentCreateRateLimit', 30, 10],
    ['comment-create', 'commentCreateRateLimit', 60, 5],
    ['chat-send', 'chatSendRateLimit', 120, 5],
]) {
    test(`${key}: ${max} lượt / ${minutes} phút mỗi tài khoản, tài khoản khác cùng IP không ảnh hưởng, hết cửa sổ thì dùng lại`, (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
        const limiter = limits[key];
        for (let i = 0; i < max; i += 1) assert.equal(hit(limiter, 1).passed, true, `lượt ${i + 1}`);
        const blocked = hit(limiter, 1);
        assert.equal(blocked.passed, false);
        assert.equal(blocked.res.statusCode, 429);
        assert.equal(blocked.res.body.limiter, name);
        assert.equal(blocked.res.body.retryAfterSec, minutes * 60);
        assert.match(blocked.res.body.message, new RegExp(`sau ${minutes} phút`));
        assert.equal(hit(limiter, 2).passed, true);
        t.mock.timers.tick(minutes * 60 * 1000 + 1);
        assert.equal(hit(limiter, 1).passed, true);
    });
}

test('chỉ gắn vào route tạo mới, đứng sau verifyToken', () => {
    const expected = {
        'POST /api/member/content/post': limits.contentCreateRateLimit,
        'POST /api/member/memories': limits.contentCreateRateLimit,
        'POST /api/member/posts/:id/comments': limits.commentCreateRateLimit,
        'POST /api/member/chat': limits.chatSendRateLimit,
    };
    const content = new Set(Object.values(expected));
    assert.equal(content.has(undefined), false);
    const attached = {};
    for (const route of listRoutes()) {
        const index = route.handlers.findIndex((h) => content.has(h));
        if (index < 0) continue;
        attached[`${route.method} ${route.path}`] = route.handlers[index];
        assert.equal(route.handlers[0].name || 'verifyToken', 'verifyToken');
        assert.ok(index > 0, route.path);
    }
    assert.deepEqual(attached, expected);
});
