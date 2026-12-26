process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

// Đăng nhập và quên mật khẩu phải trả lời giống nhau dù email có tài khoản hay không (không lộ email đã đăng ký).
const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { createMockDb, mockRes } = require('./helpers.mockDb');

// Thay module gửi thư trước khi nạp controller (controller lấy hàm ra ngay lúc nạp).
const mail = { sent: [], fail: false };
const emailPath = require.resolve('../src/shared/utils/email');
require.cache[emailPath] = {
    id: emailPath,
    filename: emailPath,
    loaded: true,
    exports: {
        isSmtpConfigured: () => true,
        sendMail: async (message) => {
            if (mail.fail) throw new Error('smtp down');
            mail.sent.push(message);
        },
    },
};
const auth = require('../src/modules/auth/auth.controller');
const rateLimits = require('../src/middleware/authRateLimit');

const PASSWORD = 'Dung#Mat-Khau-2026';
const account = { id: 7, email: 'co@vd.vn', password: bcrypt.hashSync(PASSWORD, 10), role_id: 3, status: 'active', person_id: 2 };

const mockAccounts = ({ archived = false, tokenAgeSeconds = null } = {}) => createMockDb(async (sql, params) => {
    if (/FROM accounts a\s+LEFT JOIN people p/.test(sql)) return [params[0] === account.email ? [{ ...account }] : []];
    // Như utf8mb4_unicode_ci: so email không phân biệt dấu.
    if (/^SELECT id.* FROM accounts WHERE LOWER\(TRIM\(email\)\)/.test(sql)) {
        const plain = params[0].normalize('NFD').replace(/\p{M}/gu, '');
        return [plain === account.email ? [/email FROM/.test(sql) ? { id: account.id, email: ` ${account.email}` } : { id: account.id }] : []];
    }
    if (/FROM archived_members WHERE account_id/.test(sql)) return [archived ? [{ id: 1 }] : []];
    if (/TIMESTAMPDIFF\(SECOND, created_at/.test(sql)) return [tokenAgeSeconds === null ? [] : [{ age_seconds: tokenAgeSeconds }]];
    return [[]];
});

const login = async (email, password) => {
    const res = mockRes();
    await auth.login({ body: { email, password } }, res);
    return res;
};

test('đăng nhập: email không tồn tại và sai mật khẩu trả lời y hệt nhau, đều tốn một lần so mật khẩu', async (t) => {
    mockAccounts();
    const compare = t.mock.method(bcrypt, 'compare');
    const unknown = await login('khong-co@vd.vn', 'gi-do');
    const wrong = await login(account.email, 'sai-mat-khau');
    assert.equal(unknown.statusCode, 401);
    assert.deepEqual(unknown.body, wrong.body);
    assert.equal(compare.mock.callCount(), 2, 'email không tồn tại vẫn phải so với mã băm giả');
});

test('đăng nhập: tài khoản đã lưu trữ chỉ báo "bị khóa" khi mật khẩu đúng', async () => {
    mockAccounts({ archived: true });
    const wrong = await login(account.email, 'sai-mat-khau');
    assert.equal(wrong.statusCode, 401);
    assert.match(wrong.body.message, /Email hoặc mật khẩu không chính xác/);
    const right = await login(account.email, PASSWORD);
    assert.equal(right.statusCode, 403);
    assert.match(right.body.message, /đã bị khóa/);
});

test('đăng nhập đúng vẫn cấp token như trước', async () => {
    mockAccounts();
    const res = await login(` ${account.email.toUpperCase()} `, PASSWORD);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.token);
    assert.equal(res.body.user.password, undefined);
});

const forgot = async (email) => {
    const res = mockRes();
    const background = auth.requestPasswordReset({ body: { email } }, res);
    const answeredBeforeMail = { body: res.body, sent: mail.sent.length };
    await background;
    return { res, answeredBeforeMail };
};

test('quên mật khẩu: trả lời giống nhau cho email có và không có tài khoản; thư gửi sau khi đã trả lời', async () => {
    mail.sent = [];
    mail.fail = false;
    const mock = mockAccounts();
    const unknown = await forgot('khong-co@vd.vn');
    assert.equal(mail.sent.length, 0);
    const known = await forgot(account.email);
    assert.deepEqual(unknown.res.body, known.res.body);
    assert.equal(known.res.statusCode, 200);
    assert.equal(mail.sent.length, 1);
    assert.equal(mail.sent[0].to, account.email);
    assert.equal(mock.find(/INSERT INTO password_reset_tokens/).length, 1);
});

test('quên mật khẩu: mã gửi tới email lưu trong DB, không gửi tới biến thể có dấu vừa gõ', async () => {
    mail.sent = [];
    mockAccounts();
    await forgot('có@vd.vn');
    assert.deepEqual(mail.sent.map(({ to }) => to), [account.email]);
});

test('quên mật khẩu: gửi thư lỗi vẫn trả câu chung và xóa mã vừa tạo', async () => {
    mail.sent = [];
    mail.fail = true;
    const mock = mockAccounts();
    const { res } = await forgot(account.email);
    mail.fail = false;
    assert.equal(res.statusCode, 200);
    assert.match(res.body.message, /Nếu email đã đăng ký/);
    assert.equal(mock.find(/DELETE FROM password_reset_tokens/).length, 1);
});

test('quên mật khẩu: trong thời gian chờ 60 giây không tạo mã mới, câu trả lời không đổi', async () => {
    mail.sent = [];
    const mock = mockAccounts({ tokenAgeSeconds: 10 });
    const { res } = await forgot(account.email);
    assert.equal(res.statusCode, 200);
    assert.equal(mail.sent.length, 0);
    assert.equal(mock.find(/INSERT INTO password_reset_tokens/).length, 0);
});

test('đặt lại mật khẩu thành công thì bỏ khóa đăng nhập của email đó', async () => {
    const codeHash = bcrypt.hashSync('123456', 10);
    createMockDb(async (sql) => {
        if (/FROM password_reset_tokens prt/.test(sql)) {
            return [[{ account_id: account.id, code_hash: codeHash, expires_at: new Date(Date.now() + 60000), failed_attempts: 0, account_email: account.email }]];
        }
        return [{ affectedRows: 1 }];
    });
    const cleared = [];
    const original = rateLimits.loginRateLimit[2].reset;
    rateLimits.loginRateLimit[2].reset = (key) => { cleared.push(key); return original(key); };
    const res = mockRes();
    await auth.resetPasswordWithCode({ body: { email: account.email, code: '123456', new_password: 'Mat-Khau-Moi#2026' } }, res);
    rateLimits.loginRateLimit[2].reset = original;
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(cleared, [`e:${account.email}`]);
});
