// Các đường ghi ngoài trang cây (quản lý thành viên, hồ sơ tự sửa) cũng phải làm số phiên bản cây tăng,
// và chỉ tăng khi đã ghi xong.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const controller = require('../src/modules/manager/member.controller');
const members = require('../src/modules/manager/member.service');
const relations = require('../src/modules/manager/memberRelations.service');
const archives = require('../src/modules/manager/memberArchive.service');
const profile = require('../src/modules/member/memberProfile.controller');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');

const MANAGER = { id: 9, role_id: 2 };
const ADMIN = { id: 1, role_id: 1 };

// Tài khoản 40 thuộc họ 7; quản lý 9 cũng thuộc họ 7. accountClan đổi được để giả lập chuyển họ.
function fixture(t, { accountClan = 7, failLookup = false } = {}) {
    t.mock.method(console, 'error', () => {});
    t.mock.method(console, 'warn', () => {});
    const state = { accountClan };
    createMockDb(sql => {
        if (failLookup) throw new Error('mất kết nối');
        if (/FROM accounts a INNER JOIN people p/.test(sql)) return [[{ account_id: 40, person_id: 400, clan_id: state.accountClan }]];
        if (/SELECT p\.clan_id FROM accounts a LEFT JOIN people p/.test(sql)) return [[{ clan_id: 7 }]];
        return [[]];
    });
    return state;
}

function request(user, extra = {}) {
    const emitted = [];
    const io = { to: room => ({ emit: (event, data) => emitted.push({ room, event, action: data.action }) }) };
    return { req: { user, params: {}, body: {}, app: { locals: { io } }, ...extra }, emitted };
}

const snapshot = () => ({ 5: getTreeRevision(5), 7: getTreeRevision(7), 8: getTreeRevision(8) });
function changedClans(before) {
    const after = snapshot();
    return Object.keys(before).filter(id => before[id] !== after[id]).map(Number);
}

async function run(handler, req) {
    const before = snapshot();
    const res = mockRes();
    await handler(req, res);
    return { res, changed: changedClans(before) };
}

test('quản lý tạo thành viên: họ của quản lý tăng số và nhận socket; tạo bị từ chối thì không', async (t) => {
    fixture(t);
    const create = t.mock.method(members, 'createMember', async () => ({ status: 201, body: { success: true, person_id: 400 } }));
    const { req, emitted } = request(MANAGER, { body: { first_name: 'An' } });
    const ok = await run(controller.createMember, req);
    assert.equal(ok.res.statusCode, 201);
    assert.deepEqual(ok.changed, [7]);
    assert.deepEqual(emitted, [{ room: 'clan_7', event: 'tree_updated', action: 'person_created' }]);

    create.mock.mockImplementation(async () => ({ status: 400, body: { success: false } }));
    assert.deepEqual((await run(controller.createMember, req)).changed, []);
    create.mock.mockImplementation(async () => { throw new members.MemberUpdateError(403, { code: 'PERSON_LIMIT_REACHED' }); });
    const refused = await run(controller.createMember, req);
    assert.equal(refused.res.statusCode, 403);
    assert.deepEqual(refused.changed, []);
});

test('admin tạo thành viên: tăng số của họ được chọn trong body', async (t) => {
    fixture(t);
    t.mock.method(members, 'createMember', async () => ({ status: 201, body: { success: true, person_id: 401 } }));
    const { req } = request(ADMIN, { body: { first_name: 'An', clan_id: 8 } });
    assert.deepEqual((await run(controller.createMember, req)).changed, [8]);
});

test('sửa thành viên: tăng số họ hiện tại; admin chuyển họ thì cả họ cũ lẫn họ mới; lỗi thì không tăng', async (t) => {
    const state = fixture(t);
    const update = t.mock.method(members, 'updateMemberByManager', async () => ({ body: { success: true, member: { clan_id: 7 } } }));
    const manager = request(MANAGER, { params: { id: '40' }, body: { first_name: 'Bình' } });
    assert.deepEqual((await run(controller.updateMemberByManager, manager.req)).changed, [7]);
    assert.equal(manager.emitted[0].action, 'person_updated');

    update.mock.mockImplementation(async () => {
        state.accountClan = 8;
        return { body: { success: true, member: { clan_id: 8 } } };
    });
    const admin = request(ADMIN, { params: { id: '40' }, body: { clan_id: 8 } });
    assert.deepEqual((await run(controller.updateMemberByManager, admin.req)).changed, [7, 8]);

    update.mock.mockImplementation(async () => { throw new members.MemberUpdateError(400, { message: 'Email không được để trống' }); });
    const failed = await run(controller.updateMemberByManager, manager.req);
    assert.equal(failed.res.statusCode, 400);
    assert.deepEqual(failed.changed, []);
});

test('lưu quan hệ của thành viên: thành công mới tăng số', async (t) => {
    fixture(t);
    const save = t.mock.method(relations, 'updateMemberRelations', async () => ({ body: { success: true } }));
    const { req, emitted } = request(MANAGER, { params: { id: '40' }, body: { mode: 'marriage' } });
    assert.deepEqual((await run(controller.updateMemberRelations, req)).changed, [7]);
    assert.equal(emitted[0].action, 'relations_updated');
    save.mock.mockImplementation(async () => ({ status: 400, body: { success: false } }));
    assert.deepEqual((await run(controller.updateMemberRelations, req)).changed, []);
});

test('lưu trữ và khôi phục thành viên đều tăng số; bị từ chối thì không', async (t) => {
    fixture(t);
    const archive = t.mock.method(archives, 'archiveMember', async () => ({ body: { success: true } }));
    const { req, emitted } = request(MANAGER, { params: { id: '40' } });
    assert.deepEqual((await run(controller.archiveMember, req)).changed, [7]);
    archive.mock.mockImplementation(async () => ({ status: 403, body: { success: false } }));
    assert.deepEqual((await run(controller.archiveMember, req)).changed, []);

    const restore = t.mock.method(archives, 'restoreArchivedMember', async () => ({ body: { success: true, account_id: 40 } }));
    assert.deepEqual((await run(controller.restoreArchivedMember, req)).changed, [7]);
    assert.deepEqual(emitted.map(item => item.action), ['person_archived', 'person_restored']);
    restore.mock.mockImplementation(async () => { throw new members.MemberUpdateError(404, { message: 'Không tìm thấy bản ghi lưu trữ' }); });
    assert.deepEqual((await run(controller.restoreArchivedMember, req)).changed, []);
});

test('xóa vĩnh viễn khỏi kho: một bản ghi thì tăng số họ của bản ghi đó, xóa cả kho thì mọi họ có bản ghi', async (t) => {
    fixture(t);
    const items = [{ id: 3, clan_id: 7 }, { id: 4, clan_id: 8 }];
    t.mock.method(archives, 'getArchivedMembers', async () => ({ body: { success: true, items } }));
    const one = t.mock.method(archives, 'deleteArchivedMemberPermanently', async () => ({ body: { success: true } }));
    t.mock.method(archives, 'deleteAllArchivedMembersPermanently', async () => ({ body: { success: true } }));
    const { req } = request(ADMIN, { params: { id: '4' } });
    assert.deepEqual((await run(controller.deleteArchivedMemberPermanently, req)).changed, [8]);
    assert.deepEqual((await run(controller.deleteAllArchivedMembersPermanently, req)).changed, [7, 8]);
    one.mock.mockImplementation(async () => ({ status: 404, body: { success: false } }));
    assert.deepEqual((await run(controller.deleteArchivedMemberPermanently, req)).changed, []);
});

test('đã ghi xong mà không tìm được dòng họ để báo: vẫn trả thành công', async (t) => {
    fixture(t, { failLookup: true });
    t.mock.method(relations, 'updateMemberRelations', async () => ({ body: { success: true } }));
    const { req } = request(MANAGER, { params: { id: '40' }, body: { mode: 'marriage' } });
    const { res, changed } = await run(controller.updateMemberRelations, req);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.deepEqual(changed, []);
});

const account = {
    id: 31, account_id: 31, role_id: 3, status: 'active', email: 'mai@example.org', account_email: 'mai@example.org',
    person_id: 22, account_person_id: 22, clan_id: 5, generation: 7, gender: 2, display_name: 'Đỗ Mai',
};
function profileFixture(t, roleId = 3) {
    t.mock.method(console, 'warn', () => {});
    return createMockDb(sql => {
        if (/FROM accounts a LEFT JOIN/.test(sql)) return [[{ ...account, role_id: roleId }]];
        return [[]];
    });
}

test('thành viên tự sửa hồ sơ: đổi ô có trên cây thì tăng số, không đổi gì thì giữ nguyên', async (t) => {
    profileFixture(t);
    const user = { id: 31, role_id: 3 };
    const saved = await run(profile.updateProfile, { user, body: { hometown: 'Huế' } });
    assert.equal(saved.res.statusCode, 200, JSON.stringify(saved.res.body));
    assert.deepEqual(saved.changed, [5]);
    const same = await run(profile.updateProfile, { user, body: { email: 'mai@example.org' } });
    assert.equal(same.res.statusCode, 200);
    assert.deepEqual(same.changed, []);
});

test('ảnh và tiểu sử: áp dụng ngay (quản lý) thì tăng số, còn chờ duyệt (thành viên) thì chưa', async (t) => {
    profileFixture(t, 2);
    const body = { avatar_url: '/api/media/9', avatar_media_id: 9 };
    const applied = await run(profile.proposeProfileUpdate, { user: { id: 31, role_id: 2 }, body });
    assert.equal(applied.res.statusCode, 200, JSON.stringify(applied.res.body));
    assert.deepEqual(applied.changed, [5]);

    profileFixture(t, 3);
    const pending = await run(profile.proposeProfileUpdate, { user: { id: 31, role_id: 3 }, body });
    assert.equal(pending.res.statusCode, 200, JSON.stringify(pending.res.body));
    assert.deepEqual(pending.changed, []);
});
