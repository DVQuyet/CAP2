// Mọi đường đưa vào kho lưu trữ chỉ giữ email: không mật khẩu băm, token, OTP. Phục hồi vẫn chạy.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');
const admin = require('../src/modules/admin/admin.controller');
const manager = require('../src/modules/manager/manager.controller');

const HASH = '$2b$10$bam-mat-khau';
const account = {
    id: 9, person_id: 5, role_id: 3, status: 'active', email: 'an@example.test',
    password: HASH, password_changed_at: '2026-01-01', otp_code: '123456', google_id: 'gg-1',
};
const person = { id: 5, clan_id: 3, display_name: 'Đinh An', surname: 'Đinh', first_name: 'An' };

// Trả đúng các cột câu SELECT xin, để thấy câu nào đọc cả mật khẩu.
const pick = (sql, row) => {
    const list = /^SELECT (.+?) FROM/.exec(sql)[1];
    if (list === '*') return row;
    return Object.fromEntries(list.split(',').map((name) => name.trim().split('.').pop()).map((name) => [name, row[name]]));
};
const database = (withAccount = true) => createMockDb((sql) => {
    if (/^SELECT .* FROM accounts WHERE/.test(sql)) return [withAccount ? [pick(sql, account)] : []];
    if (/^SELECT .* FROM people WHERE/.test(sql)) return [[pick(sql, person)]];
    if (/^SELECT .* FROM clans WHERE/.test(sql)) return [[{ id: 3 }]];
    return [[]];
});
const request = (id) => ({ params: { id: String(id) }, body: {}, user: { id: 1, role_id: 1, role_name: 'admin' } });

for (const [name, handler, id] of [
    ['xóa người khỏi cây', tree.deleteTreePerson, 5],
    ['admin xóa tài khoản', admin.deleteAccount, 9],
    ['admin xóa thành viên', admin.deleteMember, 5],
]) {
    test(`${name}: kho lưu trữ chỉ giữ email của tài khoản`, async () => {
        const fake = database();
        const res = mockRes();
        await handler(request(id), res);
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        const [insert] = fake.find(/^INSERT INTO archived_members/);
        assert.equal(insert.params[0], 9);
        assert.deepEqual(JSON.parse(insert.params[4]), { email: 'an@example.test' });
        assert.equal(JSON.parse(insert.params[5]).id, 5);
        assert.ok(!JSON.stringify(insert.params).includes(HASH));
    });
}

for (const [name, handler] of [['xóa người khỏi cây', tree.deleteTreePerson], ['admin xóa thành viên', admin.deleteMember]]) {
    test(`${name} chưa có tài khoản: account_json rỗng`, async () => {
        const fake = database(false);
        const res = mockRes();
        await handler(request(5), res);
        const [insert] = fake.find(/^INSERT INTO archived_members/);
        assert.equal(insert.params[0], -5);
        assert.equal(insert.params[4], '{}');
    });
}

for (const [name, handler, id, body] of [
    ['xóa tài khoản', admin.deleteAccount, 9, {}], ['xóa thành viên', admin.deleteMember, 5, {}],
    ['sửa tài khoản', admin.updateAccountAccess, 9, { first_name: 'Bình' }],
]) {
    test(`admin ${name}: khóa tài khoản rồi tới hồ sơ trong transaction trước khi ghi`, async () => {
        const fake = database();
        const res = mockRes();
        await handler({ ...request(id), body }, res);
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        const at = (re) => fake.calls.findIndex((step) => re.test(step.sql));
        const steps = [/^BEGIN/, /FROM accounts .*FOR UPDATE$/, /FROM people .*FOR UPDATE$/, /^(INSERT INTO archived_members|UPDATE people)/, /^COMMIT/].map(at);
        assert.ok(steps.every((index) => index >= 0), String(steps));
        assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
    });
}

test('phục hồi bản ghi chỉ có email: xóa dòng lưu trữ, không ghi đè tài khoản hay mật khẩu', async () => {
    const fake = createMockDb((sql) => {
        if (/FROM archived_members WHERE id/.test(sql)) return [[{ id: 7, account_id: 9, clan_id: 3, person_json: JSON.stringify(person) }]];
        if (/^SELECT .* FROM (people|accounts)/.test(sql)) return [[{ ...person, person_id: 5, account_id: 9, role_id: 3 }]];
        if (/COUNT\(/.test(sql)) return [[{ total: 0 }]];
        if (/^DELETE/.test(sql)) return [{ affectedRows: 1 }];
        return [[]];
    });
    const res = mockRes();
    await manager.restoreArchivedMember(request(7), res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(fake.find(/^DELETE FROM archived_members/).length, 1);
    assert.equal(fake.find(/^UPDATE accounts .*password/i).length, 0);
});
