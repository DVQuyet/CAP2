// P1 (soát bảo mật 26/12): đổi email đăng nhập của chính mình phải nhập đúng mật khẩu hiện tại,
// đổi xong thì token cấp trước đó hết hiệu lực (cùng mốc password_changed_at như đổi mật khẩu).
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const member = require('../src/modules/member/memberProfile.controller');
const { emailChangeRateLimit, passwordChangeRateLimit } = require('../src/middleware/authRateLimit');
const { clearAllRateLimits } = require('../src/middleware/rateLimitCore');
const { isTokenRevoked } = require('../src/middleware/authMiddleware');

const PASSWORD = 'Dung#Mat-Khau-2026';
const hash = bcrypt.hashSync(PASSWORD, 4);
const account = {
    id: 31, account_id: 31, role_id: 3, status: 'active', email: 'mai@example.org', account_email: 'mai@example.org',
    person_id: 22, account_person_id: 22, clan_id: 5, generation: 7, gender: 2, display_name: 'Đỗ Mai',
};
const user = { id: 31, role_id: 3, role_name: 'member', person_id: 22, email: 'mai@example.org' };

function fixture({ password = hash, taken = false } = {}) {
    return createMockDb((sql) => {
        if (/^SELECT password FROM accounts WHERE id/.test(sql)) return [[{ password }]];
        if (/^SELECT id FROM accounts WHERE LOWER\(TRIM\(email\)\)/.test(sql)) return [taken ? [{ id: 99 }] : []];
        if (/FROM accounts a LEFT JOIN/.test(sql)) return [[account]];
        if (/^INSERT INTO notifications/.test(sql)) return [{ insertId: 1 }];
        return [[]];
    });
}
async function save(body, options) {
    const mock = fixture(options);
    const res = mockRes();
    const disconnected = [];
    await member.updateProfile({ user, body, app: { locals: { disconnectAccount: (id) => disconnected.push(id) } } }, res);
    return { mock, res, disconnected };
}
const emailWrites = (mock) => mock.find(/^UPDATE accounts SET email/);

test('đổi email mà thiếu mật khẩu hiện tại: 400 CURRENT_PASSWORD_REQUIRED, không ghi gì', async () => {
    const { mock, res } = await save({ email: 'moi@example.org' });
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'CURRENT_PASSWORD_REQUIRED');
    assert.equal(emailWrites(mock).length, 0);
    assert.equal(mock.find(/^UPDATE people/).length, 0);
});

test('đổi email với mật khẩu sai: 400 CURRENT_PASSWORD_INCORRECT, không ghi gì và không lộ email đã có chủ', async () => {
    const { mock, res } = await save({ email: 'moi@example.org', current_password: 'SaiMatKhau1' }, { taken: true });
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'CURRENT_PASSWORD_INCORRECT');
    assert.equal(emailWrites(mock).length, 0);
    assert.equal(mock.find(/LOWER\(TRIM\(email\)\)/).length, 0, 'chưa đúng mật khẩu thì chưa tra email trùng');
});

test('tài khoản chỉ đăng nhập mạng xã hội (mật khẩu đã vô hiệu): không đổi được email cho tới khi đặt mật khẩu', async () => {
    const voided = bcrypt.hashSync(require('crypto').randomBytes(32).toString('hex'), 4);
    const { mock, res } = await save({ email: 'moi@example.org', current_password: PASSWORD }, { password: voided });
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'CURRENT_PASSWORD_INCORRECT');
    assert.match(res.body.message, /Quên mật khẩu/);
    assert.equal(emailWrites(mock).length, 0);
});

test('email mới sai định dạng hoặc có ký tự có dấu: 400 EMAIL_INVALID trước khi so mật khẩu', async () => {
    for (const email of ['khong-co-a-cong', 'mái@example.org', 'a b@example.org']) {
        const { mock, res } = await save({ email, current_password: PASSWORD });
        assert.equal(res.statusCode, 400, email);
        assert.equal(res.body.code, 'EMAIL_INVALID', email);
        assert.equal(mock.find(/^SELECT password/).length, 0);
    }
});

test('đúng mật khẩu: đổi email, ghi mốc thu hồi token, trả token mới và báo cho chủ tài khoản', async () => {
    const before = Math.floor(Date.now() / 1000);
    const { mock, res, disconnected } = await save({ email: ' Moi@Example.org ', current_password: PASSWORD });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const [write] = emailWrites(mock);
    assert.match(write.sql, /password_changed_at = FROM_UNIXTIME\(\?\)/);
    assert.equal(write.params[0], 'moi@example.org');
    const mark = write.params[1];
    assert.ok(mark >= before);
    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    assert.equal(decoded.email, 'moi@example.org');
    assert.equal(decoded.id, 31);
    assert.equal(isTokenRevoked({ passwordChangedTs: mark }, decoded), false, 'token mới còn dùng được');
    assert.equal(isTokenRevoked({ passwordChangedTs: mark }, { iat: mark - 60 }), true, 'token của phiên khác bị thu hồi');
    assert.deepEqual(disconnected, [31]);
    const [notice] = mock.find(/^INSERT INTO notifications/);
    assert.equal(notice.params[0], 31);
    assert.match(notice.params.join(' '), /mai@example\.org.*moi@example\.org/);
    assert.ok(mock.calls.findIndex((c) => c.sql === 'COMMIT') < mock.calls.indexOf(notice), 'chỉ báo sau khi đã ghi xong');
});

test('đúng mật khẩu nhưng email đã có người dùng: 400, không ghi', async () => {
    const { mock, res } = await save({ email: 'moi@example.org', current_password: PASSWORD }, { taken: true });
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Email đã được/);
    assert.equal(emailWrites(mock).length, 0);
});

test('gửi lại đúng email đang dùng (khác hoa thường): không hỏi mật khẩu, không đổi mốc token', async () => {
    const { mock, res } = await save({ email: ' MAI@example.org', hometown: 'Huế' });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.token, undefined);
    assert.equal(emailWrites(mock).length, 0);
    assert.equal(mock.find(/^SELECT password/).length, 0);
    assert.equal(mock.find(/^UPDATE people/).length, 1);
});

test('thiếu cột password_changed_at (chưa migrate): vẫn đổi được email', async () => {
    const mock = fixture();
    const db = require('../src/config/db');
    const { getConnection } = db;
    db.getConnection = async () => {
        const conn = await getConnection();
        const { query } = conn;
        conn.query = async (sql, params) => {
            if (/password_changed_at = FROM_UNIXTIME/.test(sql)) throw Object.assign(new Error('x'), { code: 'ER_BAD_FIELD_ERROR' });
            return query(sql, params);
        };
        return conn;
    };
    const res = mockRes();
    await member.updateProfile({ user, body: { email: 'moi@example.org', current_password: PASSWORD } }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(mock.find(/^UPDATE accounts SET email = \? WHERE id = \?$/)[0].params, ['moi@example.org', 31]);
});

test('lượt thử mật khẩu khi đổi email tính chung hạn mức với đổi mật khẩu; lưu hồ sơ thường không tính', () => {
    clearAllRateLimits();
    const hit = (limiter, body) => {
        const res = mockRes();
        let passed = false;
        limiter({ user: { id: 31 }, body, headers: {} }, res, () => { passed = true; });
        return passed ? 200 : res.statusCode;
    };
    for (let i = 0; i < 30; i += 1) assert.equal(hit(emailChangeRateLimit, { hometown: 'Huế' }), 200);
    for (let i = 0; i < 6; i += 1) assert.equal(hit(emailChangeRateLimit, { email: 'a@b.co', current_password: 'x' }), 200);
    for (let i = 0; i < 4; i += 1) assert.equal(hit(passwordChangeRateLimit, { current_password: 'x' }), 200);
    assert.equal(hit(emailChangeRateLimit, { email: 'a@b.co', current_password: 'x' }), 429);
    assert.equal(hit(passwordChangeRateLimit, { current_password: 'x' }), 429);
    assert.equal(hit(emailChangeRateLimit, { hometown: 'Huế' }), 200);
    clearAllRateLimits();
});

// Đường quản trị: sửa email người khác giữ nguyên quyền cũ; tự sửa email của mình thì phải qua trang hồ sơ.
test('admin tự đổi email của mình qua /api/admin/accounts/:id bị từ chối; sửa người khác và gửi lại email cũ vẫn được', async () => {
    const admin = require('../src/modules/admin/admin.controller');
    const run = async (id, body) => {
        const mock = createMockDb((sql, params) => (/FROM accounts/.test(sql)
            ? [[{ id: Number(params[0]), person_id: null, role_id: 1, status: 'active', email: 'goc@example.test' }]] : [[]]));
        const res = mockRes();
        await admin.updateAccountAccess({ params: { id }, body, user: { id: 9, role_id: 1 }, app: { locals: {} } }, res);
        return { res, writes: emailWrites(mock).length };
    };
    const self = await run('9', { email: 'khac@example.test' });
    assert.equal(self.res.statusCode, 400, JSON.stringify(self.res.body));
    assert.match(self.res.body.message, /trang hồ sơ/);
    assert.equal(self.writes, 0);
    assert.equal((await run('9', { email: 'GOC@example.test' })).res.statusCode, 200);
    const other = await run('10', { email: 'khac@example.test' });
    assert.equal(other.res.statusCode, 200, JSON.stringify(other.res.body));
    assert.equal(other.writes, 1);
});

test('admin tự đổi email của mình qua /api/manager/members/:id bị từ chối', async (t) => {
    t.mock.method(console, 'error', () => {});
    const members = require('../src/modules/manager/member.controller');
    const mock = createMockDb((sql) => (/FROM accounts a INNER JOIN people p .*WHERE a.id =/.test(sql)
        ? [[{ role_id: 1, account_id: 9, clan_id: 7, person_id: 53, status: 'active', email: 'goc@example.test' }]] : [[]]));
    const res = mockRes();
    await members.updateMemberByManager({ user: { id: 9, role_id: 1 }, params: { id: '9' }, body: { email: 'khac@example.test' }, app: { locals: {} } }, res);
    assert.equal(res.statusCode, 400, JSON.stringify(res.body));
    assert.equal(res.body.code, 'EMAIL_CHANGE_NEEDS_PASSWORD');
    assert.equal(mock.find(/^UPDATE accounts/).length, 0);
});
