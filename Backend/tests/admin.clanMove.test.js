// Chuyển một người sang dòng họ khác khi họ còn cha mẹ/vợ chồng/con trong cây sẽ để lại quan hệ vắt qua hai dòng họ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');
const admin = require('../src/modules/admin/admin.controller');
const manager = require('../src/modules/manager/member.controller');

const person = { id: 5, clan_id: 3, display_name: 'Đinh An', surname: 'Đinh', middle_name: null, first_name: 'An', gender: 1, generation: 2, is_living: 1 };
const database = (related, usage = {}) => createMockDb((sql, params) => {
    if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, account_limit: 10, plan_name: 'Thử' }]];
    if (/AS current_people/.test(sql)) return [[{ current_people: usage.people || 0 }]];
    if (/AS current_accounts/.test(sql)) return [[{ current_accounts: usage.accounts || 0 }]];
    if (/FROM clans WHERE id/.test(sql)) return [params[0] === 404 ? [] : [{ id: params[0] }]];
    if (/father_id = \? OR mother_id = \?/.test(sql)) return [related ? [{ related: 1 }] : []];
    if (/FROM accounts a INNER JOIN people p/.test(sql)) return [[{ ...person, account_id: 9, person_id: 5, role_id: 3, status: 'active', email: 'x@example.test' }]];
    if (/FROM accounts WHERE/.test(sql)) return [[{ id: 9, person_id: 5, role_id: 3, email: 'x@example.test', status: 'active' }]];
    if (/FROM people p LEFT JOIN accounts a/.test(sql)) return [[person]];
    if (/FROM people/.test(sql)) return [[person]];
    return [[]];
});
const call = async (handler, id, body) => {
    const res = mockRes();
    await handler({ params: { id }, body, query: {}, headers: {}, user: { id: 1, role_id: 1, role_name: 'admin' }, app: { locals: {} } }, res);
    return res;
};
// Đồ thị họ 3 có thêm người 51 để làm cha; người 5 chưa có quan hệ nào.
const withRelative = () => {
    const base = database(false);
    const db = require('../src/config/db');
    const { query, getConnection } = db;
    const run = (sql, params) => (/FROM people p[\s\S]*WHERE p\.clan_id = \? AND am\.id IS NULL/.test(sql)
        ? [[person, { ...person, id: 51, first_name: 'Cha', generation: 1 }]] : query(sql, params));
    db.query = async (sql, params) => run(sql, params);
    db.getConnection = async () => ({ ...(await getConnection()), query: db.query });
    return base;
};
const names = { display_name: 'Đinh An', surname: 'Đinh', middle_name: '', first_name: 'An' };

for (const [name, handler, id, body] of [
    ['form sửa người', tree.updateTreePerson, '5', {}],
    ['admin sửa thành viên', admin.updateMember, '5', { ...names, gender: 1, birth_date: null, hometown: '', generation: 2 }],
    ['admin sửa tài khoản', admin.updateAccountAccess, '9', { ...names, role_id: 3 }],
    ['admin sửa thành viên ở màn hình quản lý', manager.updateMemberByManager, '9', {}],
]) {
    test(`${name}: không chuyển sang dòng họ đã hết chỗ người hoặc tài khoản`, async () => {
        for (const [usage, code] of [[{ people: 20 }, 'PERSON_LIMIT_REACHED'], [{ accounts: 10 }, 'ACCOUNT_LIMIT_REACHED']]) {
            const fake = database(false, usage);
            const res = await call(handler, id, { ...body, clan_id: 4 });
            assert.equal(res.statusCode, 403, JSON.stringify(res.body));
            assert.equal(res.body.code, code);
            assert.equal(fake.find(/^UPDATE people/).length, 0);
            assert.equal(fake.find(/^COMMIT$/).length, 0);
            const locks = fake.find(/FROM clans WHERE id = \? .*FOR UPDATE/).map((entry) => entry.params[0]);
            assert.deepEqual([...new Set(locks)], [3, 4], 'khóa cả hai dòng họ theo thứ tự id');
            assert.equal((await call(handler, id, { ...body, clan_id: 3 })).statusCode, 200, 'ở lại họ cũ thì không xét gói');
        }
    });

    test(`${name}: không chuyển họ khi còn quan hệ trong cây; không có quan hệ thì chuyển được`, async () => {
        const blocked = database(true);
        for (const clan_id of handler === tree.updateTreePerson || handler === manager.updateMemberByManager ? [4] : [4, null]) {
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

for (const [name, handler, id] of [
    ['form sửa người', tree.updateTreePerson, '5'],
    ['màn hình quản lý', manager.updateMemberByManager, '9'],
]) {
    test(`${name}: không vừa chuyển họ vừa thêm quan hệ (gia đình sẽ nằm ở họ cũ)`, async () => {
        for (const relation of [{ parent_father_id: 51 }, { children_ids: [51] }]) {
            const fake = withRelative();
            const res = await call(handler, id, { ...relation, clan_id: 4 });
            assert.equal(res.statusCode, 400, JSON.stringify(res.body));
            assert.equal(res.body.code, 'CLAN_MOVE_WITH_RELATIONS');
            assert.match(res.body.message, /chuyển dòng họ trước/);
            assert.equal(fake.find(/^(INSERT INTO (families|children)|UPDATE people|COMMIT)/).length, 0);
        }
        withRelative();
        const empty = await call(handler, id, { parent_father_id: null, parent_mother_id: null, clan_id: 4 });
        assert.equal(empty.statusCode, 200, `ô quan hệ để trống không chặn việc chuyển: ${JSON.stringify(empty.body)}`);
    });
}
