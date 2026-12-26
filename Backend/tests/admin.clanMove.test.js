// Chuyển một người sang dòng họ khác khi họ còn cha mẹ/vợ chồng/con trong cây sẽ để lại quan hệ vắt qua hai dòng họ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');
const admin = require('../src/modules/admin/admin.controller');

const person = { id: 5, clan_id: 3, display_name: 'Đinh An', surname: 'Đinh', middle_name: null, first_name: 'An', gender: 1, generation: 2, is_living: 1 };
const database = (related) => createMockDb((sql, params) => {
    if (/FROM clans WHERE id/.test(sql)) return [params[0] === 404 ? [] : [{ id: params[0] }]];
    if (/father_id = \? OR mother_id = \?/.test(sql)) return [related ? [{ related: 1 }] : []];
    if (/FROM accounts WHERE/.test(sql)) return [[{ id: 9, person_id: 5, role_id: 3, email: 'x@example.test' }]];
    if (/FROM people p LEFT JOIN accounts a/.test(sql)) return [[person]];
    if (/FROM people/.test(sql)) return [[person]];
    return [[]];
});
const call = async (handler, id, body) => {
    const res = mockRes();
    await handler({ params: { id }, body, query: {}, headers: {}, user: { id: 1, role_id: 1, role_name: 'admin' }, app: { locals: {} } }, res);
    return res;
};
const names = { display_name: 'Đinh An', surname: 'Đinh', middle_name: '', first_name: 'An' };

for (const [name, handler, id, body] of [
    ['form sửa người', tree.updateTreePerson, '5', {}],
    ['admin sửa thành viên', admin.updateMember, '5', { ...names, gender: 1, birth_date: null, hometown: '', generation: 2 }],
    ['admin sửa tài khoản', admin.updateAccountAccess, '9', { ...names, role_id: 3 }],
]) {
    test(`${name}: không chuyển họ khi còn quan hệ trong cây; không có quan hệ thì chuyển được`, async () => {
        const blocked = database(true);
        for (const clan_id of name === 'form sửa người' ? [4] : [4, null]) {
            const res = await call(handler, id, { ...body, clan_id });
            assert.equal(res.statusCode, 400, JSON.stringify(res.body));
            assert.match(res.body.message, /quan hệ/);
        }
        assert.equal(blocked.find(/^UPDATE people/).length, 0);
        assert.equal(blocked.find(/^COMMIT$/).length, 0);

        assert.equal((await call(handler, id, { ...body, clan_id: 3 })).statusCode, 200, 'giữ nguyên dòng họ thì không bị chặn');
        const free = database(false);
        const moved = await call(handler, id, { ...body, clan_id: 4 });
        assert.equal(moved.statusCode, 200, JSON.stringify(moved.body));
        assert.ok(free.find(/^UPDATE people/)[0].params.includes(4));
    });
}
