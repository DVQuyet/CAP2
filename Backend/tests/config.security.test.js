const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDbSsl, collectSecurityWarnings, warnInsecureConfig } = require('../src/config/securityCheck');

const STRONG = 'k'.repeat(48);

test('TLS tới DB: bật kiểm chứng thư thì kiểm cả tên máy chủ; mặc định giữ như trước', () => {
    assert.equal(buildDbSsl({ DB_HOST: 'db.vd.vn' }), undefined);
    assert.deepEqual(buildDbSsl({ DB_HOST: 'db.vd.vn', DB_SSL: 'true' }), { rejectUnauthorized: false });
    assert.deepEqual(buildDbSsl({ DB_HOST: 'db.vd.vn', DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'true' }),
        { rejectUnauthorized: true, verifyIdentity: true });
    assert.deepEqual(buildDbSsl({ DB_HOST: '10.0.0.5', DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'true' }), { rejectUnauthorized: true });
});

test('cảnh báo khóa JWT ngắn và DB từ xa chưa kiểm chứng thư, không in giá trị bí mật', () => {
    const lines = [];
    const warnings = warnInsecureConfig({ JWT_SECRET: 'khoa-ngan', DB_HOST: 'db.vd.vn', DB_SSL: 'true' }, (text) => lines.push(text));
    assert.equal(warnings.length, 2);
    assert.match(lines[0], /JWT_SECRET/);
    assert.match(lines[0], /DB_SSL_REJECT_UNAUTHORIZED=true/);
    assert.doesNotMatch(lines[0], /khoa-ngan|db\.vd\.vn/);
    assert.match(collectSecurityWarnings({ JWT_SECRET: STRONG, DB_HOST: 'db.vd.vn' })[0], /DB_SSL=true/);
});

test('cấu hình tốt hoặc DB ở máy mình thì không cảnh báo', () => {
    assert.deepEqual(collectSecurityWarnings({ JWT_SECRET: STRONG, DB_HOST: '127.0.0.1' }), []);
    assert.deepEqual(collectSecurityWarnings({ JWT_SECRET: STRONG, DB_HOST: 'db.vd.vn', DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'true' }), []);
    assert.deepEqual(warnInsecureConfig({ JWT_SECRET: STRONG, DB_HOST: 'localhost' }, () => assert.fail('không được ghi log')), []);
});
