// Khóa sửa tạm của thành viên: không với tới người bị ẩn trên cây, không lộ họ qua thông báo lỗi, hết hiệu lực khi đã chuyển họ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { assertTreeMutationPermission, getTreeEditSessionForAccount } = require('../src/shared/utils/treeEditPermissions');
const tree = require('../src/modules/genealogy/tree.controller');

const MEMBER = 10;
const HIDDEN = 22; // chỉ xuất hiện qua gia đình ẩn với người 20
const CHILD = 23; // con của gia đình ẩn, vẫn hiển thị là con của người 20
const person = (id, name, generation, gender, birth_date) => ({
    id, clan_id: 1, display_name: name, first_name: name, generation, gender, birth_date, birth_date_precision: 'exact', is_living: 1,
});
let people, families, mock;

test.beforeEach(() => {
    people = [person(MEMBER, 'Đinh Người Hỏi', 2, 1, '1965-01-01'), person(20, 'Đinh Chồng', 2, 1, '1960-01-01'),
        person(21, 'Lê Vợ Cả', 2, 2, '1962-01-01'), person(HIDDEN, 'Trần Ẩn', 2, 2, '1970-01-01'), person(CHILD, 'Đinh Con', 3, 1, '1995-01-01')];
    families = [{ id: 5, clan_id: 1, father_id: 20, mother_id: 21, visibility: 'public' },
        { id: 6, clan_id: 1, father_id: 20, mother_id: HIDDEN, visibility: 'managers' }];
    const minutes = 30 * 60 * 1000;
    mock = createMockDb((sql, params) => {
        const one = (id) => people.filter((row) => row.id === Number(id)).map((row) => ({ ...row }));
        if (/INFORMATION_SCHEMA/i.test(sql)) return [[{ COLUMN_NAME: 'raw_key' }]];
        if (/FROM member_tree_edit_keys/.test(sql)) {
            return [[{ id: 1, member_account_id: 50, member_person_id: MEMBER, clan_id: 1, created_at: new Date(),
                expires_at: new Date(Date.now() + minutes), expires_remaining_ms: minutes, created_remaining_ms: minutes }]];
        }
        if (/FROM accounts a/.test(sql)) return [one(MEMBER).map((row) => ({ account_id: 50, person_id: row.id, clan_id: row.clan_id }))];
        if (/generation IN/.test(sql)) return [people.filter((row) => row.clan_id === params[0] && params.slice(1).includes(row.generation))];
        if (/FROM people WHERE id = \? AND clan_id = \?/.test(sql)) return [one(params[0]).filter((row) => row.clan_id === params[1])];
        if (/FROM people WHERE id|FROM people p LEFT JOIN accounts a ON a.person_id = p.id WHERE p.id/.test(sql)) return [one(params[0])];
        if (/FROM people p/.test(sql)) return [people.map((row) => ({ ...row }))];
        if (/JOIN children|FROM children/.test(sql)) return [[{ family_id: 6, person_id: CHILD, child_type: 'biological', sort_order: 0 }]];
        if (/FROM families/.test(sql)) return [families.map((row) => ({ ...row }))];
        return [[]];
    });
});

const run = async (handler, { params = {}, body = {} }) => {
    const res = mockRes();
    await handler({ user: { id: 50, role_id: 3 }, headers: { 'x-tree-edit-key': 'GPEK-X' }, params, body, query: {}, app: { locals: {} } }, res);
    return res;
};

test('người bị ẩn không nằm trong danh sách được sửa; sửa, dời chỗ thẳng theo id bị 403', async () => {
    assert.deepEqual((await getTreeEditSessionForAccount(50, 'GPEK-X')).allowedNodeIds, [10, 20, 21, 23]);
    assert.equal((await run(tree.updateTreePerson, { params: { id: HIDDEN }, body: { hometown: 'Huế' } })).statusCode, 403);
    assert.equal((await run(tree.updatePersonPosition, { params: { id: HIDDEN }, body: { tree_x: 1, tree_y: 1 } })).statusCode, 403);
    assert.equal(mock.find(/^UPDATE/).length, 0);

    families[1].visibility = 'public';
    assert.ok((await getTreeEditSessionForAccount(50, 'GPEK-X')).allowedNodeIds.includes(HIDDEN), 'không ẩn thì vẫn sửa được');
});

test('lỗi kiểm quan hệ không nêu tên, ngày sinh, id của người bị ẩn', async () => {
    const res = await run(tree.updateTreePerson, { params: { id: CHILD }, body: { birth_date: '1969-05-05' } });
    assert.ok(res.statusCode >= 400, JSON.stringify(res.body));
    assert.equal(res.body.success, false);
    assert.ok(res.body.message);
    assert.doesNotMatch(JSON.stringify(res.body), /Trần Ẩn|1970|\b22\b/);
    assert.equal(mock.find(/^COMMIT/).length, 0);
});

test('lỗi chỉ nói về người mình thấy được thì giữ nguyên; cảnh báo sau khi lưu cũng được lọc', async () => {
    const res = await run(tree.updateTreePerson, { params: { id: CHILD }, body: { birth_date: '1959-05-05' } });
    assert.match(res.body.message, /Đinh Chồng/);
    assert.doesNotMatch(JSON.stringify(res.body), /Trần Ẩn|\b22\b/);
    const saved = await run(tree.updateTreePerson, { params: { id: CHILD }, body: { hometown: 'Huế' } });
    assert.equal(saved.statusCode, 200, JSON.stringify(saved.body));
    assert.doesNotMatch(JSON.stringify(saved.body), /Trần Ẩn|\b22\b/);
});

test('người giữ khóa đã chuyển họ: khóa của họ cũ hết hiệu lực, không ghi được vị trí ở họ mới', async () => {
    people.find((row) => row.id === MEMBER).clan_id = 2;
    assert.equal(await getTreeEditSessionForAccount(50, 'GPEK-X'), null);
    for (const id of [MEMBER, 20]) {
        const permission = await assertTreeMutationPermission({ user: { id: 50, role_id: 3 }, headers: { 'x-tree-edit-key': 'GPEK-X' } },
            { action: 'move_person', affectedPersonIds: [id] });
        assert.equal(permission.status, 403);
        assert.equal((await run(tree.updatePersonPosition, { params: { id }, body: { tree_x: 9, tree_y: 9 } })).statusCode, 403);
    }
    assert.equal(mock.find(/^UPDATE/).length, 0);
});

test('hồ sơ ghi trong khóa không còn ở họ cấp khóa: không cho sửa hồ sơ đó', async () => {
    // Tài khoản đã gắn sang hồ sơ khác cùng họ, còn hồ sơ cũ nằm ở họ khác.
    const { buildGenerationEditScope } = require('../src/shared/utils/treeEditPermissions');
    people.find((row) => row.id === MEMBER).clan_id = 2;
    assert.deepEqual((await buildGenerationEditScope(MEMBER, 1)).allowedNodeIds, []);
});
