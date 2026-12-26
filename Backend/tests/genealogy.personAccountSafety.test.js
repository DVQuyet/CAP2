// Thao tác trên người của cây có kèm tài khoản: không được khóa nhầm quản lý/admin, và phải có hiệu lực ngay.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');
const admin = require('../src/modules/admin/admin.controller');

const CLAN = 3;
const person = { id: 5, clan_id: CLAN, display_name: 'Đinh An', surname: 'Đinh', first_name: 'An', gender: 1, generation: 2, is_living: 1 };

// target: tài khoản gắn với người số 5; người gọi là tài khoản số 1.
const database = (target) => createMockDb((sql) => {
    if (/SELECT p\.clan_id FROM accounts a/.test(sql)) return [[{ clan_id: CLAN }]];
    if (/FROM accounts WHERE/.test(sql)) return [target ? [{ email: 'x@example.test', person_id: 5, ...target }] : []];
    if (/FROM people p LEFT JOIN accounts a/.test(sql)) return [[{ ...person, account_id: target?.id }]];
    if (/FROM people/.test(sql)) return [[person]];
    return [[]];
});
const request = (roleId, body = {}) => {
    const disconnected = [];
    return {
        disconnected, params: { id: '5' }, body, query: {}, headers: {},
        user: { id: 1, role_id: roleId, role_name: ['', 'admin', 'manager', 'member'][roleId] },
        app: { locals: { disconnectAccount: (id) => disconnected.push(id) } },
    };
};
const call = async (handler, req) => {
    const res = mockRes();
    await handler(req, res);
    return res;
};

for (const [name, handler, roleId, target, status] of [
    ['quản lý xóa hồ sơ của chính mình khỏi cây', tree.deleteTreePerson, 2, { id: 1, role_id: 2 }, 400],
    ['quản lý xóa quản lý khác khỏi cây', tree.deleteTreePerson, 2, { id: 9, role_id: 2 }, 403],
    ['quản lý xóa admin khỏi cây', tree.deleteTreePerson, 2, { id: 9, role_id: 1 }, 403],
    ['admin xóa admin khác khỏi cây', tree.deleteTreePerson, 1, { id: 9, role_id: 1 }, 403],
    ['admin xóa chính mình từ màn hình phả hệ', admin.deleteMember, 1, { id: 1, role_id: 1 }, 400],
    ['admin xóa admin khác từ màn hình phả hệ', admin.deleteMember, 1, { id: 9, role_id: 1 }, 400],
]) {
    test(`${name}: bị chặn, không ghi kho lưu trữ`, async () => {
        const fake = database(target);
        const res = await call(handler, request(roleId));
        assert.equal(res.statusCode, status, JSON.stringify(res.body));
        assert.equal(res.body.success, false);
        assert.equal(fake.find(/^INSERT INTO archived_members/).length, 0);
    });
}

test('quản lý vẫn xóa được thành viên thường và người chưa có tài khoản', async () => {
    for (const target of [{ id: 9, role_id: 3 }, null]) {
        const fake = database(target);
        const res = await call(tree.deleteTreePerson, request(2));
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        assert.equal(fake.find(/^INSERT INTO archived_members/)[0].params[0], target ? 9 : -5);
    }
});
