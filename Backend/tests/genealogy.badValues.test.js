// Giá trị DB không nhận (ngày không có thật, chữ quá dài, số vượt cột) là lỗi nhập: trả 400, hoàn tác, không phải 500.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');
const admin = require('../src/modules/admin/admin.controller');

const person = { id: 5, clan_id: 3, display_name: 'Đinh An', first_name: 'An', gender: 1, generation: 1, is_living: 1 };
const database = (code) => createMockDb((sql, params) => {
    if (/^(INSERT INTO|UPDATE) (people|families|events|clans)/.test(sql)) throw Object.assign(new Error(`${code}: bảng people`), { code });
    if (/FROM clans WHERE id/.test(sql)) return [[{ id: params[0], clan_name: 'Họ thử' }]];
    if (/FROM clans/.test(sql)) return [[]];
    if (/person_limit/.test(sql)) return [[{ id: 1, clan_id: 3, status: 'free', person_limit: 200, current_people: 1 }]];
    if (/FROM \(SELECT \* FROM families WHERE id/.test(sql)) return [[{ clan_id: 3, father_id: 5, mother_id: null }]];
    if (/^SELECT .* FROM families/.test(sql)) return [[{ id: 7, clan_id: 3, father_id: 5, mother_id: null }]];
    if (/FROM people/.test(sql)) return [/FROM people p/.test(sql) ? [{ ...person }, { ...person, id: 6, gender: 2 }] : [{ ...person }]];
    return [[]];
});
const call = async (handler, params, body) => {
    const res = mockRes();
    await handler({ params, body, query: {}, headers: {}, user: { id: 1, role_id: 1, role_name: 'admin' }, app: { locals: {} } }, res);
    return res;
};

for (const [name, handler, params, body] of [
    ['thêm người', tree.createPerson, {}, { clan_id: 3, display_name: 'An', is_living: 0, birth_date: '1950-02-31' }],
    ['sửa người', tree.updateTreePerson, { id: '5' }, { birth_date: 'abc' }],
    ['sửa gia đình', tree.updateFamily, { familyId: '7' }, { marriage_date: '1950-02-31' }],
    ['tạo gia đình', tree.createFamily, {}, { clan_id: 3, father_id: 5, mother_id: 6, marriage_date: '1950-02-31' }],
    ['đổi vị trí', tree.updatePersonPosition, { id: '5' }, { tree_x: 9e15, tree_y: 0 }],
    ['admin sửa thành viên', admin.updateMember, { id: '5' }, { hometown: 'x' }],
    ['admin tạo sự kiện', admin.createEvent, {}, { clan_id: 3, title: 'x' }],
    ['admin sửa dòng họ', admin.updateClan, { clanId: '3' }, { clan_name: 'Họ thử' }],
]) {
    test(`${name}: giá trị DB từ chối trả 400, không lộ thông báo của DB`, async () => {
        for (const code of ['ER_TRUNCATED_WRONG_VALUE', 'ER_DATA_TOO_LONG', 'ER_WARN_DATA_OUT_OF_RANGE']) {
            database(code);
            const res = await call(handler, params, body);
            assert.equal(res.statusCode, 400, `${code} ${JSON.stringify(res.body)}`);
            assert.equal(res.body.success, false);
            assert.ok(!res.body.message.includes('ER_') && !res.body.message.includes('people'));
        }
        database('ER_LOCK_DEADLOCK');
        assert.equal((await call(handler, params, body)).statusCode, 500, 'lỗi hệ thống vẫn là 500');
    });
}

test('lịch sử xác nhận: limit lẻ được cắt phần thập phân (LIMIT 1.5 là lỗi SQL)', async () => {
    const audit = require('../src/modules/genealogy/genealogyAudit.controller');
    const fake = createMockDb((sql, params) => (/FROM clans WHERE id/.test(sql) ? [[{ id: params[0] }]] : [[]]));
    const res = mockRes();
    await audit.listRelationOverrides({ params: {}, query: { clan_id: '3', limit: '1.5' }, body: {}, user: { id: 1, role_id: 1 } }, res);
    assert.equal(res.statusCode, 200);
    const [read] = fake.find(/genealogy_relation_overrides o/);
    assert.equal(read.params.at(-1), 1);
});
