// Q-4: thành viên có khóa sửa tạm (phạm vi "limited") không được nối quan hệ tới người ngoài phạm vi,
// không sửa được gia đình hay bố cục của dòng họ khác. DB giả, không chạm DB thật.
const test = require('node:test');
const assert = require('assert');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { assertTreeMutationPermission } = require('../src/shared/utils/treeEditPermissions');
const treeController = require('../src/modules/genealogy/tree.controller');

const OWN_CLAN = 1;
const OTHER_CLAN = 2;
const MEMBER_PERSON = 10;
const IN_SCOPE = [10, 11, 12]; // đời của thành viên, trên một đời và dưới một đời
const OUTSIDE = 99; // cùng dòng họ nhưng khác đời
const FAMILIES = {
    5: { id: 5, clan_id: OWN_CLAN, father_id: 10, mother_id: null }, // cha thuộc phạm vi
    6: { id: 6, clan_id: OTHER_CLAN, father_id: null, mother_id: null }, // gia đình chưa có cha mẹ ở họ khác
};
const PEOPLE = {
    10: { id: 10, clan_id: OWN_CLAN, gender: 'male', generation: 2, display_name: 'Người 2', first_name: 'Người' },
    11: { id: 11, clan_id: OWN_CLAN, gender: 'female', generation: 1, display_name: 'Người 1', first_name: 'Người' },
    12: { id: 12, clan_id: OWN_CLAN, gender: 'male', generation: 3, display_name: 'Người 3', first_name: 'Người' },
    99: { id: 99, clan_id: OWN_CLAN, gender: 'male', generation: 7, display_name: 'Người 7', first_name: 'Người' },
};

const handler = (sql, params) => {
    if (/FROM INFORMATION_SCHEMA\.COLUMNS/i.test(sql)) return [[{ COLUMN_NAME: 'raw_key' }]];
    if (/FROM member_tree_edit_keys/.test(sql)) {
        return [[{
            id: 1, member_account_id: 50, member_person_id: MEMBER_PERSON, clan_id: OWN_CLAN,
            expires_at: new Date(Date.now() + 30 * 60 * 1000), created_at: new Date(),
            expires_remaining_ms: 30 * 60 * 1000, created_remaining_ms: 30 * 60 * 1000,
        }]];
    }
    if (/FROM accounts a/.test(sql)) return [[{ account_id: params[0], person_id: MEMBER_PERSON, clan_id: OWN_CLAN }]];
    if (/SELECT id, generation FROM people WHERE id = \? AND clan_id = \?/.test(sql)) return [[PEOPLE[params[0]]].filter(Boolean)];
    if (/SELECT id FROM people WHERE clan_id = \? AND generation IN/.test(sql)) return [IN_SCOPE.map((id) => ({ id }))];
    if (/FROM people WHERE id = \? LIMIT 1/.test(sql)) return [[PEOPLE[params[0]]].filter(Boolean)];
    if (/SELECT id FROM clans WHERE id = \? LIMIT 1/.test(sql)) return [[{ id: params[0] }]];
    if (/SELECT \* FROM families WHERE id = \?/.test(sql)) return [[FAMILIES[params[0]]].filter(Boolean)];
    return [[]];
};

let mock;
test.beforeEach(() => { mock = createMockDb(handler); });

const memberReq = ({ body = {}, params = {} } = {}) => ({
    user: { id: 50, account_id: 50, role_id: 3, role_name: 'member' },
    headers: { 'x-tree-edit-key': 'GPEK-TEST' },
    body,
    params,
    query: {},
    app: { get: () => null },
});

const run = async (handlerName, req) => {
    const res = mockRes();
    await treeController[handlerName](req, res);
    return res;
};

// Không được mở giao dịch quan hệ (khóa dòng họ) hay ghi gì vào bảng quan hệ.
const assertNoRelationWrite = () => {
    const writes = mock.find(/FOR UPDATE|^(INSERT|UPDATE|DELETE)\b.*\b(families|children|people)\b/i);
    assert.deepStrictEqual(writes.map((c) => c.sql), []);
};

test('khóa giới hạn: sửa thông tin/vị trí người trong phạm vi được, người ngoài phạm vi bị 403', async () => {
    const inside = await assertTreeMutationPermission(memberReq(), { action: 'move_person', affectedPersonIds: [11] });
    assert.strictEqual(inside.ok, true);
    assert.strictEqual(inside.scope, 'limited');
    const outside = await assertTreeMutationPermission(memberReq(), { action: 'update_person', affectedPersonIds: [OUTSIDE] });
    assert.strictEqual(outside.ok, false);
    assert.strictEqual(outside.status, 403);
});

test('khóa giới hạn: nối cha/mẹ cho người trong phạm vi tới người ngoài phạm vi bị 403', async () => {
    for (const name of ['linkRelations', 'previewRelations']) {
        const res = await run(name, memberReq({ body: { person_id: MEMBER_PERSON, parent_father_id: OUTSIDE } }));
        assert.strictEqual(res.statusCode, 403, name);
        assert.strictEqual(res.body.success, false);
    }
    assertNoRelationWrite();
});

test('khóa giới hạn: nối quan hệ cho người ngoài phạm vi bị 403', async () => {
    const res = await run('linkRelations', memberReq({ body: { person_id: OUTSIDE, spouse_id: MEMBER_PERSON } }));
    assert.strictEqual(res.statusCode, 403);
    assertNoRelationWrite();
});

test('khóa giới hạn: sửa người trong phạm vi kèm cha mẹ hoặc hôn nhân ngoài phạm vi bị 403', async () => {
    for (const body of [{ parent_father_id: OUTSIDE }, { spouse_id: OUTSIDE }, { children_ids: [OUTSIDE] }]) {
        const res = await run('updateTreePerson', memberReq({ params: { id: String(MEMBER_PERSON) }, body }));
        assert.strictEqual(res.statusCode, 403, JSON.stringify(body));
    }
    assertNoRelationWrite();
});

test('khóa giới hạn: phản hồi sửa người không kèm email đăng nhập, trạng thái tài khoản hay lý do kiểm duyệt', async () => {
    mock = createMockDb((sql, params) => (/a\.email AS account_email/.test(sql)
        ? [[{ ...PEOPLE[11], phone: '0900', account_email: 'x@example.test', account_status: 'active', moderation_reason: 'lý do', pending_bio: 'nháp' }]]
        : /FROM people p .*WHERE p\.clan_id = \?/.test(sql) ? [[PEOPLE[11]]] : handler(sql, params)));
    const res = await run('updateTreePerson', memberReq({ params: { id: '11' }, body: { hometown: 'Huế' } }));
    assert.strictEqual(res.statusCode, 200, JSON.stringify(res.body));
    assert.strictEqual(res.body.person.phone, '0900', 'form sửa vẫn cần thông tin liên hệ trong hồ sơ');
    for (const field of ['account_email', 'account_status', 'moderation_reason', 'pending_bio']) assert.ok(!(field in res.body.person), field);
});

test('khóa giới hạn: tạo gia đình hoặc thêm con với người ngoài phạm vi bị 403', async () => {
    const family = await run('createFamily', memberReq({ body: { father_id: MEMBER_PERSON, mother_id: OUTSIDE } }));
    assert.strictEqual(family.statusCode, 403);
    const child = await run('addFamilyChild', memberReq({ params: { familyId: '5' }, body: { person_id: OUTSIDE } }));
    assert.strictEqual(child.statusCode, 403);
    assertNoRelationWrite();
});

test('khóa giới hạn: đổi cha/mẹ hoặc danh sách con của gia đình sang người ngoài phạm vi bị 403', async () => {
    for (const body of [{ father_id: OUTSIDE }, { mother_id: OUTSIDE }, { children_ids: [OUTSIDE] }]) {
        const res = await run('updateFamily', memberReq({ params: { familyId: '5' }, body }));
        assert.strictEqual(res.statusCode, 403, JSON.stringify(body));
    }
    assertNoRelationWrite();
});

test('khóa giới hạn: gia đình chưa có cha mẹ ở dòng họ khác cũng không sửa được', async () => {
    const res = await run('updateFamily', memberReq({ params: { familyId: '6' }, body: { father_id: OUTSIDE } }));
    assert.strictEqual(res.statusCode, 403);
    assertNoRelationWrite();
});

test('khóa giới hạn: lưu bố cục chỉ ghi vào dòng họ của khóa, bỏ qua clan_id gửi lên', async () => {
    const res = await run('saveTreeLayoutBatch', memberReq({
        body: { clan_id: OTHER_CLAN, nodes: [{ person_id: 11, tree_x: 1, tree_y: 2 }], line_routes: { a: { b: 1 } } },
    }));
    assert.notStrictEqual(res.statusCode, 403);
    const settingWrites = mock.find(/tree_layout_settings/).filter((c) => /^(INSERT|UPDATE|SELECT)/.test(c.sql));
    assert.ok(settingWrites.length > 0);
    settingWrites.forEach((c) => assert.strictEqual(Number(c.params[0]), OWN_CLAN, c.sql));
});

test('khóa giới hạn: PATCH people/layout cũng chỉ ghi cài đặt bố cục của dòng họ của khóa', async () => {
    const res = await run('saveTreeLayout', memberReq({
        body: { clan_id: OTHER_CLAN, people: [{ id: 11, tree_x: 3, tree_y: 4 }], line_routes: { a: { b: 1 } }, tree_style: { theme: 'x' } },
    }));
    assert.notStrictEqual(res.statusCode, 403);
    const insert = mock.find(/^INSERT INTO tree_layout_settings/);
    const style = mock.find(/^UPDATE clans SET tree_style/);
    assert.strictEqual(insert.length, 1);
    assert.strictEqual(Number(insert[0].params[0]), OWN_CLAN);
    assert.strictEqual(style.length, 1);
    assert.strictEqual(Number(style[0].params.at(-1)), OWN_CLAN);
});
