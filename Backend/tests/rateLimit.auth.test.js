process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { EventEmitter } = require('events');
const rateLimits = require('../src/middleware/authRateLimit');
const { clearAllRateLimits } = require('../src/middleware/rateLimitCore');
const { normalizeIp, trustProxySetting } = require('../src/middleware/clientAddress');

test.beforeEach(() => clearAllRateLimits());

const makeRes = () => {
    const res = new EventEmitter();
    Object.assign(res, { statusCode: 200, body: null, headers: {} });
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (body) => { res.body = body; return res; };
    res.set = (name, value) => { res.headers[name] = value; return res; };
    return res;
};

// Chạy cả chuỗi lớp giới hạn như Express; trả res để test tự kết thúc phản hồi bằng finish(status).
const enter = (chain, req) => {
    const res = makeRes();
    const layers = Array.isArray(chain) ? chain : [chain];
    let index = 0;
    let passed = false;
    const next = () => {
        if (index >= layers.length) { passed = true; return; }
        layers[index++](req, res, next);
    };
    next();
    const finish = (status) => {
        res.statusCode = status;
        res.emit('finish');
    };
    if (!passed) res.emit('finish'); // bị chặn: phản hồi 429 kết thúc ngay
    return { res, passed, finish };
};

// Một lượt gọi trọn vẹn: qua được các lớp thì máy chủ trả status.
const call = (chain, req, status) => {
    const attempt = enter(chain, req);
    if (attempt.passed) attempt.finish(status);
    return attempt;
};

const login = (ip, email) => ({ ip, body: { email, password: 'x' } });

test('đăng nhập đúng không bị tính vào hạn mức: 30 lượt thành công cùng IP vẫn qua', () => {
    for (let i = 0; i < 30; i += 1) {
        assert.strictEqual(call(rateLimits.loginRateLimit, login('10.0.0.1', `nguoi${i}@vd.vn`), 200).passed, true, `lượt ${i + 1}`);
    }
});

test('đăng nhập sai 20 lần từ một IP thì IP đó bị chặn, IP khác vẫn vào được', () => {
    for (let i = 0; i < 20; i += 1) {
        assert.strictEqual(call(rateLimits.loginRateLimit, login('10.0.0.2', `khac${i}@vd.vn`), 401).passed, true);
    }
    const blocked = call(rateLimits.loginRateLimit, login('10.0.0.2', 'moi@vd.vn'), 401);
    assert.strictEqual(blocked.passed, false);
    assert.strictEqual(blocked.res.statusCode, 429);
    assert.strictEqual(blocked.res.body.limiter, 'login');
    assert.ok(blocked.res.body.retryAfterSec >= 1);
    assert.match(blocked.res.body.message, /sau \d+ phút/);
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.0.0.3', 'moi@vd.vn'), 200).passed, true);
});

test('dò một tài khoản từ nhiều IP: sau 10 lần sai thì email đó bị chặn ở mọi IP', () => {
    for (let i = 0; i < 10; i += 1) {
        assert.strictEqual(call(rateLimits.loginRateLimit, login(`10.1.0.${i + 1}`, 'NanNhan@vd.vn'), 401).passed, true);
    }
    const blocked = call(rateLimits.loginRateLimit, login('10.1.0.99', ' nannhan@VD.vn '), 401);
    assert.strictEqual(blocked.res.statusCode, 429);
    assert.strictEqual(blocked.res.body.limiter, 'login-account');
    assert.match(blocked.res.body.message, /Quên mật khẩu/);
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.1.0.99', 'nguoikhac@vd.vn'), 200).passed, true);
});

test('các biến thể dấu, chữ rộng và ký tự ẩn của một email dùng chung hạn mức như cách DB so email', () => {
    const forms = ['nguoi@vd.vn', 'ngưoi@vd.vn', 'nguòi@vd.vn', 'NGUOI@vd.vn', 'ｎguoi@vd.vn', 'nguoi\u200b@vd.vn'];
    for (let i = 0; i < 10; i += 1) {
        assert.strictEqual(call(rateLimits.loginRateLimit, login(`10.11.0.${i + 1}`, forms[i % forms.length]), 401).passed, true);
    }
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.11.0.90', 'nguoi@vd.vn'), 401).res.body.limiter, 'login-account');
    rateLimits.clearLoginFailures('nguoi@vd.vn');
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.11.0.91', 'nguoi@vd.vn'), 200).passed, true);
});

test('đăng nhập đúng xóa các lần gõ sai trước đó của email', () => {
    for (let i = 0; i < 9; i += 1) call(rateLimits.loginRateLimit, login('10.2.0.1', 'hayquen@vd.vn'), 401);
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.2.0.1', 'hayquen@vd.vn'), 200).passed, true);
    for (let i = 0; i < 9; i += 1) {
        assert.strictEqual(call(rateLimits.loginRateLimit, login('10.2.0.2', 'hayquen@vd.vn'), 401).passed, true, `sai lại lần ${i + 1}`);
    }
});

test('gửi song song không vượt được hạn mức: lượt đang chờ cũng giữ chỗ', () => {
    const pending = [];
    for (let i = 0; i < 15; i += 1) pending.push(enter(rateLimits.loginRateLimit, login(`10.3.0.${i + 1}`, 'songsong@vd.vn')));
    assert.strictEqual(pending.filter((attempt) => attempt.passed).length, 10);
    pending.filter((attempt) => attempt.passed).forEach((attempt) => attempt.finish(401));
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.3.0.50', 'songsong@vd.vn'), 401).res.statusCode, 429);
});

test('lỗi máy chủ (5xx) không bị tính là đăng nhập sai', () => {
    for (let i = 0; i < 12; i += 1) call(rateLimits.loginRateLimit, login('10.4.0.1', 'loimay@vd.vn'), 500);
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.4.0.1', 'loimay@vd.vn'), 200).passed, true);
});

test('đặt lại mật khẩu xong thì bỏ khóa đăng nhập của email', () => {
    for (let i = 0; i < 10; i += 1) call(rateLimits.loginRateLimit, login(`10.5.0.${i + 1}`, 'bikhoa@vd.vn'), 401);
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.5.0.90', 'bikhoa@vd.vn'), 200).res.statusCode, 429);
    rateLimits.clearLoginFailures(' BiKhoa@vd.vn');
    assert.strictEqual(call(rateLimits.loginRateLimit, login('10.5.0.91', 'bikhoa@vd.vn'), 200).passed, true);
});

test('quên mật khẩu: mỗi email tối đa 5 lượt/giờ dù đổi IP, email không tồn tại cũng tính như nhau', () => {
    const forgot = (ip, email) => ({ ip, body: { email } });
    for (let i = 0; i < 5; i += 1) {
        assert.strictEqual(call(rateLimits.forgotPasswordRateLimit, forgot(`10.6.0.${i + 1}`, 'hopthu@vd.vn'), 200).passed, true);
    }
    const blocked = call(rateLimits.forgotPasswordRateLimit, forgot('10.6.0.77', 'HopThu@vd.vn'), 200);
    assert.strictEqual(blocked.res.statusCode, 429);
    assert.strictEqual(blocked.res.body.limiter, 'forgot-password-account-hour');
    assert.strictEqual(call(rateLimits.forgotPasswordRateLimit, forgot('10.6.0.77', 'khac@vd.vn'), 200).passed, true);
});

test('quên mật khẩu: một IP tối đa 5 lượt/15 phút', () => {
    for (let i = 0; i < 5; i += 1) call(rateLimits.forgotPasswordRateLimit, { ip: '10.7.0.1', body: { email: `a${i}@vd.vn` } }, 200);
    const blocked = call(rateLimits.forgotPasswordRateLimit, { ip: '10.7.0.1', body: { email: 'a9@vd.vn' } }, 200);
    assert.strictEqual(blocked.res.body.limiter, 'forgot-password');
});

test('thiếu email thì lớp theo email bỏ qua, lớp theo IP vẫn đếm', () => {
    for (let i = 0; i < 20; i += 1) call(rateLimits.loginRateLimit, { ip: '10.8.0.1', body: {} }, 400);
    assert.strictEqual(call(rateLimits.loginRateLimit, { ip: '10.8.0.1', body: {} }, 400).res.body.limiter, 'login');
});

test('webhook thanh toán: chỉ lượt sai khóa mới tính', () => {
    const limiter = rateLimits.paymentWebhookRateLimit;
    for (let i = 0; i < 200; i += 1) assert.strictEqual(call(limiter, { ip: '10.9.0.1' }, 200).passed, true);
    for (let i = 0; i < 100; i += 1) assert.strictEqual(call(limiter, { ip: '10.9.0.1' }, i % 2 ? 400 : 404).passed, true, 'đúng khóa nhưng không khớp đơn');
    for (let i = 0; i < 30; i += 1) call(limiter, { ip: '10.9.0.2' }, 401);
    assert.strictEqual(call(limiter, { ip: '10.9.0.2' }, 401).res.statusCode, 429);
});

test('địa chỉ: IPv6 gom theo /64, IPv4 bọc trong IPv6 đưa về IPv4', () => {
    assert.strictEqual(normalizeIp('::ffff:203.0.113.7'), '203.0.113.7');
    assert.strictEqual(normalizeIp('203.0.113.7'), '203.0.113.7');
    assert.strictEqual(normalizeIp('2001:0db8:00a1:0002:aaaa:bbbb:cccc:0001'), normalizeIp('2001:db8:a1:2::9'));
    assert.notStrictEqual(normalizeIp('2001:db8:a1:2::9'), normalizeIp('2001:db8:a1:3::9'));
    assert.strictEqual(normalizeIp('::1'), '0:0:0:0::/64');
    assert.strictEqual(normalizeIp(''), 'anonymous');
});

test('cùng dải IPv6 /64 dùng chung hạn mức', () => {
    for (let i = 0; i < 10; i += 1) call(rateLimits.invitationAcceptRateLimit, { ip: `2001:db8:1:1::${i + 1}` }, 400);
    assert.strictEqual(call(rateLimits.invitationAcceptRateLimit, { ip: '2001:db8:1:1:ffff::1' }, 400).res.statusCode, 429);
    assert.strictEqual(call(rateLimits.invitationAcceptRateLimit, { ip: '2001:db8:1:2::1' }, 400).passed, true);
});

test('TRUST_PROXY: mặc định 1, nhận số, true/false và danh sách mạng', () => {
    assert.strictEqual(trustProxySetting(undefined), 1);
    assert.strictEqual(trustProxySetting(''), 1);
    assert.strictEqual(trustProxySetting('2'), 2);
    assert.strictEqual(trustProxySetting('false'), false);
    assert.strictEqual(trustProxySetting('true'), true);
    assert.strictEqual(trustProxySetting('loopback, 10.0.0.0/8'), 'loopback, 10.0.0.0/8');
});

const handlerNames = (router, method, routePath) => {
    const layer = router.stack.find((item) => item.route && item.route.path === routePath && item.route.methods[method]);
    assert.ok(layer, `không thấy route ${method.toUpperCase()} ${routePath}`);
    return layer.route.stack.map((item) => item.name);
};
const limiterCount = (names) => names.filter((name) => name === 'authRateLimit').length;

test('route xác thực gắn đủ lớp giới hạn', () => {
    const router = require('../src/modules/auth/auth.routes');
    assert.strictEqual(limiterCount(handlerNames(router, 'post', '/login')), 3);
    assert.strictEqual(limiterCount(handlerNames(router, 'post', '/forgot-password')), 3);
    assert.strictEqual(limiterCount(handlerNames(router, 'post', '/reset-password')), 1);
    assert.strictEqual(limiterCount(handlerNames(router, 'post', '/register')), 1);
});

test('route lời mời và thanh toán có lớp giới hạn, lớp theo tài khoản đứng sau verifyToken', () => {
    const invitations = require('../src/modules/invitations/invitation.routes');
    assert.strictEqual(limiterCount(handlerNames(invitations, 'post', '/accept')), 1);
    const create = handlerNames(invitations, 'post', '/');
    assert.ok(create.indexOf('verifyToken') < create.indexOf('authRateLimit'), create.join(','));

    const payments = require('../src/modules/payment/payment.routes');
    const pay = handlerNames(payments, 'post', '/sepay/create');
    assert.ok(pay.indexOf('verifyToken') < pay.indexOf('authRateLimit'), pay.join(','));
    assert.strictEqual(limiterCount(handlerNames(payments, 'post', '/sepay/webhook')), 1);
});
