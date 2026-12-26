require('./setup.env');
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { mockRes } = require('./helpers.mockDb');
const { requirePlainEmail } = require('../src/middleware/plainEmail');

const run = (email) => {
    const res = mockRes();
    let passed = false;
    requirePlainEmail({ body: email === undefined ? undefined : { email } }, res, () => { passed = true; });
    return { passed, res };
};

test('email ASCII và giá trị trống/sai kiểu đi tiếp để schema của route xử lý', () => {
    for (const email of ['an.nguyen+ho@vd.vn', '  AN@vd.vn ', '', null, undefined, 5, {}]) {
        assert.equal(run(email).passed, true, String(email));
    }
});

test('email có ký tự có dấu hoặc ký tự ẩn bị trả 400', () => {
    for (const email of ['án@vd.vn', 'an@vd.vń', 'an\u200b@vd.vn', 'ａn@vd.vn']) {
        const { passed, res } = run(email);
        assert.equal(passed, false, email);
        assert.equal(res.statusCode, 400);
        assert.equal(res.body.code, 'EMAIL_INVALID');
    }
});

test('các route gửi mã và đăng ký đều có lớp này, đăng nhập thì không', () => {
    const router = require('../src/modules/auth/auth.routes');
    const names = (path) => router.stack.find((layer) => layer.route?.path === path && layer.route.methods.post)
        .route.stack.map((layer) => layer.name);
    for (const path of ['/forgot-password', '/reset-password', '/register', '/register-clan-manager']) {
        assert.ok(names(path).includes('requirePlainEmail'), path);
    }
    assert.ok(!names('/login').includes('requirePlainEmail'));
});
