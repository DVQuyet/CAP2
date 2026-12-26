// Quyền xem tệp: token Bearer đi qua verifyJwt (chỉ HS256), cùng một cửa với authMiddleware.
require('./setup.env');
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const db = require('../src/config/db');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const { viewer } = require('../src/shared/utils/mediaAccess');

const sign = (payload, options) => jwt.sign(payload, process.env.JWT_SECRET, options);
const ask = (token, scheme = 'Bearer') => viewer({ headers: { authorization: `${scheme} ${token}` }, query: {} });

function accounts(t, row = { role_id: 3, status: 'active' }, archived = false) {
    const { query, getConnection } = db;
    invalidateAccountCache();
    t.after(() => { Object.assign(db, { query, getConnection }); invalidateAccountCache(); });
    return createMockDb((sql) => {
        if (/FROM accounts WHERE/.test(sql)) return [row ? [row] : []];
        return [/FROM archived_members/.test(sql) && archived ? [{ id: 1 }] : []];
    });
}

test('token HS256 ký bằng JWT_SECRET được nhận, quyền lấy từ DB', async (t) => {
    accounts(t);
    assert.deepEqual(await ask(sign({ id: 21, role_id: 1 })), { id: 21, role_id: 3 });
    assert.deepEqual(await ask(sign({ account_id: 21 }, { algorithm: 'HS256' }), 'bearer'), { id: 21, role_id: 3 });
});

test('token ký thuật toán khác HS256 bị từ chối và không tra tài khoản', async (t) => {
    const mock = accounts(t);
    for (const algorithm of ['HS384', 'HS512']) {
        assert.equal(await ask(sign({ id: 21 }, { algorithm })), null, algorithm);
    }
    const unsigned = jwt.sign({ id: 21 }, '', { algorithm: 'none' });
    assert.equal(await ask(unsigned), null, 'none');
    assert.equal(mock.calls.length, 0);
});

test('token hỏng, sai khóa, hết hạn, header sai dạng đều bị từ chối', async (t) => {
    const mock = accounts(t);
    const good = sign({ id: 21 });
    assert.equal(await ask('khong-phai-jwt'), null);
    assert.equal(await ask(good.slice(0, -3) + 'xyz'), null, 'chữ ký bị sửa');
    assert.equal(await ask(jwt.sign({ id: 21 }, 'khoa-khac')), null, 'sai khóa');
    assert.equal(await ask(sign({ id: 21 }, { expiresIn: -10 })), null, 'hết hạn');
    assert.equal(await ask(good, 'Basic'), null);
    assert.equal(await ask(`${good} thua`), null, 'thừa phần sau token');
    assert.equal(mock.calls.length, 0);
});

test('token có scope, tài khoản bị khóa, bị lưu trữ, không còn hoặc token bị thu hồi: vẫn bị từ chối như cũ', async (t) => {
    accounts(t);
    assert.equal(await ask(sign({ id: 21, scope: 'media' })), null);
    assert.equal(await ask(sign({ email: 'a@example.test' })), null, 'không gắn tài khoản');
    accounts(t, { role_id: 3, status: 'rejected' });
    assert.equal(await ask(sign({ id: 21 })), null, 'bị từ chối');
    accounts(t, { role_id: 3, status: 'active' }, true);
    assert.equal(await ask(sign({ id: 21 })), null, 'bị lưu trữ');
    accounts(t, null);
    assert.equal(await ask(sign({ id: 21 })), null, 'không còn tài khoản');
    const now = Math.floor(Date.now() / 1000);
    accounts(t, { role_id: 3, status: 'active', password_changed_ts: now });
    assert.equal(await ask(sign({ id: 21, iat: now - 60 })), null, 'cấp trước lần đổi mật khẩu');
    assert.deepEqual(await ask(sign({ id: 21, iat: now + 1 })), { id: 21, role_id: 3 });
});

test('mediaAccess.js không tự gọi jwt.verify', () => {
    const source = fs.readFileSync(path.join(__dirname, '../src/shared/utils/mediaAccess.js'), 'utf8');
    assert.doesNotMatch(source, /jwt\.verify\(|require\('jsonwebtoken'\)/);
    assert.match(source, /verifyJwt\(/);
});
