// Email đăng nhập luôn lưu chữ thường, để mọi chỗ so email (đăng nhập, lời mời, chống trùng) khớp nhau.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const clan = require('../src/modules/clan/clan.controller');
const member = require('../src/modules/member/member.controller');

test('đăng ký dòng họ: email lưu chữ thường', async () => {
    const state = seedTwoClans(createSqliteDb());
    const body = { clan_name: 'Họ Mới', password: 'Dung#Mat-Khau-2026', display_name: 'Lê Mới', first_name: 'Mới', surname: 'Lê' };
    const res = await call(state, clan.registerClanWithManager, 12, { body: { ...body, email: ' QuanLy@Example.Test ' } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(state.all('SELECT email FROM accounts WHERE id = ?', res.body.account_id), [{ email: 'quanly@example.test' }]);
});

test('sửa hồ sơ: email lưu chữ thường, không nhận email của người khác viết hoa', async () => {
    const state = seedTwoClans(createSqliteDb());
    const password = 'Dung#Mat-Khau-2026'; // đổi email phải kèm mật khẩu hiện tại
    state.sqlite.prepare('UPDATE accounts SET password = ? WHERE id = 12').run(require('bcryptjs').hashSync(password, 4));
    const save = (email) => call(state, member.updateProfile, 12, { body: { email, current_password: password } });
    const taken = await save('TK13@Example.Test');
    assert.equal(taken.statusCode, 400);
    assert.match(taken.body.message, /Email đã được/);
    assert.equal((await save('Moi@Example.Test')).statusCode, 200);
    assert.deepEqual(state.all('SELECT email FROM accounts WHERE id = 12'), [{ email: 'moi@example.test' }]);
});
