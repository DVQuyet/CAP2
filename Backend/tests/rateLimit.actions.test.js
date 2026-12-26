// Bản soát 26/12 mục N: tạo nhắc việc, tạo lịch, báo đóng quỹ, xuất PDF sổ gia phả có giới hạn lượt theo tài khoản.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const limits = require('../src/middleware/actionRateLimit');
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

for (const [name, key, max] of [
    ['reminder-create', 'reminderCreateRateLimit', 30],
    ['calendar-create', 'calendarCreateRateLimit', 30],
    ['fund-report', 'fundReportRateLimit', 20],
    ['book-pdf', 'bookPdfRateLimit', 10],
]) {
    test(`${key}: ${max} lượt / 10 phút mỗi tài khoản, tài khoản khác cùng IP không ảnh hưởng, hết cửa sổ thì dùng lại`, (t) => {
        t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
        const limiter = limits[key];
        for (let i = 0; i < max; i += 1) assert.equal(hit(limiter, 1).passed, true, `lượt ${i + 1}`);
        const blocked = hit(limiter, 1);
        assert.equal(blocked.passed, false);
        assert.equal(blocked.res.statusCode, 429);
        assert.equal(blocked.res.body.limiter, name);
        assert.equal(hit(limiter, 2).passed, true);
        t.mock.timers.tick(10 * 60 * 1000 + 1);
        assert.equal(hit(limiter, 1).passed, true);
    });
}

test('gắn đúng các route bản soát nêu tên, đứng sau verifyToken và checkRole', () => {
    const expected = {
        'POST /api/member/reminders': limits.reminderCreateRateLimit,
        'POST /api/calendar/events': limits.calendarCreateRateLimit,
        'POST /api/member/fund/report-payment': limits.fundReportRateLimit,
        'GET /api/member/genealogy-book.pdf': limits.bookPdfRateLimit,
        'GET /api/manager/tree/genealogy-book.pdf': limits.bookPdfRateLimit,
    };
    const known = new Set(Object.values(limits));
    const attached = {};
    for (const route of listRoutes()) {
        const index = route.handlers.findIndex((h) => known.has(h));
        if (index < 0) continue;
        attached[`${route.method} ${route.path}`] = route.handlers[index];
        assert.ok(index >= 2, `${route.path}: sau verifyToken và checkRole`);
    }
    assert.deepEqual(attached, expected);
});
