process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const { BOOT_REVISION, getTreeRevision } = require('../src/modules/genealogy/treeRevision');
const moderation = require('../src/modules/manager/moderation.controller');
const admin = require('../src/modules/admin/admin.controller');
const clan = require('../src/modules/clan/clan.controller');
const auth = require('../src/modules/auth/auth.controller');
const me = require('../src/modules/me/me.controller');
const gedcom = require('../src/modules/genealogy/gedcomPreview.controller');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { previewGedcom } = require('../src/modules/genealogy/gedcomPreview.service');

const ADMIN = { id: 1, role_id: 1 };
const MANAGER = { id: 4, role_id: 2 };
const pending = { account_id: 8, id: 8, person_id: 11, clan_id: 7, role_id: 3, status: 'pending' };
const clans = [5, 7, 8];
const snapshot = () => clans.map(id => Number(getTreeRevision(id)));

// Mốc giờ cố định như treeRevision.test.js để mỗi lần phát tăng đúng một đơn vị.
async function check(t, mock, handler, req, clanId, action, status) {
    t.mock.method(Date, 'now', () => BOOT_REVISION);
    t.mock.method(console, 'error', () => {});
    const emitted = [];
    const io = { to: room => ({ emit(event, data) {
        emitted.push({ room, event, action: data.action, commits: mock.find(/^COMMIT$/).length });
    } }) };
    const expected = snapshot();
    if (action) expected[clans.indexOf(clanId)]++;
    const res = mockRes();
    await handler({ user: ADMIN, params: {}, body: {}, ...req, app: { locals: { io } } }, res);
    assert.equal(res.statusCode, status, JSON.stringify(res.body));
    assert.deepEqual(snapshot(), expected);
    assert.deepEqual(emitted, action
        ? [{ room: 'clan_' + clanId, event: 'tree_updated', action, commits: 1 }]
        : []);
    return res;
}

function writes(label, fixture, handler, req, clanId, action, status = 200) {
    test(label + ' thành công tăng đúng 1 sau commit', async t => {
        const mock = fixture();
        const res = await check(t, mock, handler, req, clanId, action, status);
        assert.equal(res.body.success, true);
        assert.equal(Object.hasOwn(res.body, 'treeAction'), false);
        assert.equal(Object.hasOwn(res.body, 'clanId'), false);
    });
    test(label + ' lỗi commit không tăng', async t => {
        const mock = fixture();
        const connect = db.getConnection;
        const commit = t.mock.fn(async () => { throw new Error('mất kết nối'); });
        t.mock.method(db, 'getConnection', async () => ({
            ...await connect(),
            commit,
        }));
        await check(t, mock, handler, req, clanId, null, 500);
        assert.equal(commit.mock.callCount(), 1);
        assert.equal(mock.find(/^ROLLBACK$/).length, 1);
    });
}

function reviewFixture(affectedRows = 1, target = pending) {
    return createMockDb(sql => {
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', account_limit: 10 }]];
        if (/FROM clans/.test(sql)) return [[{ id: 7 }]];
        if (/^SELECT DISTINCT a.id AS account_id/.test(sql)) return [[]];
        if (/FROM (accounts|people)/.test(sql)) return [[target]];
        if (/^UPDATE/.test(sql)) return [{ affectedRows }];
        if (/^INSERT/.test(sql)) return [{ insertId: 1 }];
        return [[]];
    });
}

const approve = { user: MANAGER, params: { id: '8' } };
const profile = { user: ADMIN, params: { id: '11' } };
writes('Duyệt tài khoản chờ', reviewFixture, moderation.approveUser, approve, 7, 'person_created');
writes('Duyệt hồ sơ', reviewFixture, moderation.approveProfileUpdate, profile, 7, 'person_updated');

for (const [handler, req] of [[moderation.approveUser, approve], [moderation.approveProfileUpdate, profile]]) {
    test(handler.name + ' không còn dòng chờ duyệt thì không tăng', async t => {
        await check(t, reviewFixture(0), handler, req, 7, null, 409);
    });
}

test('Tài khoản đã kích hoạt trả thành công và không tăng', async t => {
    await check(t, reviewFixture(1, { ...pending, status: 'active' }), moderation.approveUser, approve, 7, null, 200);
});

test('Từ chối hồ sơ chỉ đổi trạng thái duyệt, không tăng', async t => {
    await check(t, reviewFixture(), moderation.rejectProfileUpdate, profile, 7, null, 200);
});

test('Socket lỗi sau khi duyệt hồ sơ vẫn trả 200 và tăng đúng 1', async t => {
    t.mock.method(Date, 'now', () => BOOT_REVISION);
    t.mock.method(console, 'error', () => {});
    const mock = reviewFixture();
    const before = Number(getTreeRevision(7));
    const io = { to() { throw new Error('mất kết nối'); } };
    const res = mockRes();
    await moderation.approveProfileUpdate({ ...profile, app: { locals: { io } } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(mock.find(/^COMMIT$/).length, 1);
    assert.equal(mock.find(/^ROLLBACK$/).length, 0);
    assert.equal(Number(getTreeRevision(7)), before + 1);
});

const registration = {
    clan_name: 'Họ Mới', email: 'moi@example.test', password: 'Mat-khau-dai-2026!', display_name: 'Nguyễn Văn Mới',
};
const account = { email: 'a@example.test', password: 'Matkhau4789!', first_name: 'An', clan_id: 5 };
const withManager = {
    clan_name: registration.clan_name, manager_email: account.email,
    manager_password: account.password, manager_first_name: account.first_name,
};

function accountFixture() {
    return createMockDb(sql => {
        if (/FROM plans/.test(sql)) return [[{ id: 1 }]];
        if (/FROM clans WHERE id/.test(sql)) return [[{ id: 5 }]];
        if (/^INSERT INTO clans/.test(sql)) return [{ insertId: 8 }];
        if (/^INSERT INTO people/.test(sql)) return [{ insertId: 12 }];
        if (/^INSERT INTO accounts/.test(sql)) return [{ insertId: 7 }];
        return [[]];
    });
}

writes('Admin tạo quản lý', accountFixture, admin.createManagerAccount, { body: account }, 5, 'person_created', 201);
writes('Admin tạo tài khoản có hồ sơ', accountFixture, admin.createAccount, { body: account }, 5, 'person_created', 201);
writes('Admin tạo họ kèm quản lý', accountFixture, admin.createClan, { body: withManager }, 8, 'person_created', 201);
writes('Đăng ký họ kèm quản lý', accountFixture, clan.registerClanWithManager,
    { user: undefined, body: registration }, 8, 'person_created');

test('Admin tạo họ không kèm người không tăng', async t => {
    const mock = accountFixture();
    await check(t, mock, admin.createClan, { body: { clan_name: registration.clan_name } }, 8, null, 201);
    assert.equal(mock.find(/^INSERT INTO people/).length, 0);
});

for (const fields of [{ clan_id: null }, { status: 'pending' }, { status: 'rejected' }]) {
    test('Admin tạo hồ sơ chưa hiện trên cây không tăng ' + JSON.stringify(fields), async t => {
        await check(t, accountFixture(), admin.createAccount, { body: { ...account, ...fields } }, 5, null, 201);
    });
}

test('Đăng ký tài khoản chờ duyệt chưa tăng', async t => {
    await check(t, accountFixture(), auth.register, { user: undefined, body: account }, 5, null, 200);
});

function accessFixture(status) {
    return createMockDb(sql => {
        if (/FROM accounts WHERE id/.test(sql)) return [[{ ...pending, status }]];
        if (/FROM people WHERE id/.test(sql)) return [[{ clan_id: 7 }]];
        if (/^UPDATE accounts/.test(sql)) return [{ affectedRows: 1 }];
        return [[]];
    });
}

const access = status => ({ params: { id: '8' }, body: { status } });
writes('Admin kích hoạt người đang ẩn', () => accessFixture('pending'),
    admin.updateAccountAccess, access('active'), 7, 'person_updated');
writes('Admin ẩn người đang hiện', () => accessFixture('active'),
    admin.updateAccountAccess, access('rejected'), 7, 'person_updated');

for (const status of ['pending', 'rejected']) {
    test('Admin đổi pending sang ' + status + ' vẫn ẩn, không tăng', async t => {
        await check(t, accessFixture('pending'), admin.updateAccountAccess, access(status), 7, null, 200);
    });
}

test('Admin chỉ đổi email không tăng', async t => {
    const req = { params: { id: '8' }, body: { email: registration.email } };
    await check(t, accessFixture('active'), admin.updateAccountAccess, req, 7, null, 200);
});

const user = { id: 31, role_id: 3, invite_generation: 2, invite_clan_id: 8 };
const mai = {
    id: 31, role_id: 3, status: 'active', email: 'mai@example.org', person_id: 22,
    clan_id: 5, generation: 7, gender: 2, display_name: 'Đỗ Mai', profile_completed: 1,
};

function profileFixture(existing = true, update = { affectedRows: 1, changedRows: 1 }) {
    return createMockDb(sql => {
        if (/FROM accounts WHERE id .*FOR UPDATE/.test(sql)) return [[{ ...mai, person_id: existing ? 22 : null }]];
        if (/FROM accounts a LEFT JOIN/.test(sql)) return [[mai]];
        if (/FROM account_clans/.test(sql)) return [[{ clan_id: 5 }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 5 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, account_limit: 10 }]];
        if (/FROM people WHERE id/.test(sql)) return [[{ ...mai, id: 22 }]];
        if (/^INSERT INTO people/.test(sql)) return [{ insertId: 22 }];
        if (/^UPDATE people/.test(sql)) return [update];
        return [[]];
    });
}

const edit = { user, body: { hometown: 'Huế' } };
writes('Hoàn thiện hồ sơ mới', () => profileFixture(false), me.updateMyProfile,
    { user, body: { full_name: mai.display_name, gender: '2' } }, 5, 'person_created');
writes('Sửa hồ sơ đã có', profileFixture, me.updateMyProfile, edit, 5, 'person_updated');

test('Không có ô hồ sơ để ghi thì không tăng', async t => {
    const mock = profileFixture();
    await check(t, mock, me.updateMyProfile, { user, body: { bio: '' } }, 5, null, 200);
    assert.equal(mock.find(/^UPDATE people/).length, 0);
});

for (const affectedRows of [0, 1]) {
    test('UPDATE hồ sơ không thay đổi dữ liệu, affectedRows = ' + affectedRows, async t => {
        const mock = profileFixture(true, { affectedRows, changedRows: 0 });
        await check(t, mock, me.updateMyProfile, edit, 5, null, 200);
        assert.equal(mock.find(/^UPDATE people/).length, 1);
    });
}

// Dùng lại bộ dữ liệu genealogy.gedcomCommit.test.js. Ca gộp chỉ cập nhật hồ sơ có sẵn.
async function gedcomFixture(action, fail) {
    const merge = action === 'merge';
    const person = { id: 1, display_name: 'Đinh Văn Ba', bio: 'Ghi chú' };
    const buffer = Buffer.from(buildGedcom(merge ? { people: [person] } : {
        people: [person, { id: 2, display_name: 'Lê Hoa' }],
        families: [{ id: 1, father_id: 1 }], children: [{ family_id: 1, person_id: 2 }],
    }));
    let id = 20, digest, prior;
    const people = merge ? [{ id: 4, display_name: 'Tên cũ', bio: null, generation: 1, clan_id: 8 }] : [];
    const mock = createMockDb((sql, params) => {
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 10, account_limit: 10 }]];
        if (/COUNT\(/.test(sql)) return [[{ current_people: people.length, current_accounts: 0 }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 8 }]];
        if (/FROM people p/.test(sql)) return [structuredClone(people)];
        if (/^SELECT file_sha256/.test(sql)) return [prior ? [prior] : []];
        if (/^INSERT INTO gedcom_imports/.test(sql)) digest = params[3];
        if (/^UPDATE gedcom_imports/.test(sql)) {
            if (fail) throw new Error('lỗi thử');
            prior = { file_sha256: digest, result_json: params[0] };
        }
        if (/^INSERT/.test(sql)) return [{ insertId: ++id }];
        return [[]];
    });
    const { preview_hash } = await previewGedcom(buffer, 8);
    mock.calls.length = 0;
    const decisions = merge ? [{ importRef: '@I1@', action, targetPersonId: 4 }] : [];
    if (action === 'skip') decisions.push(...['@I1@', '@I2@'].map(importRef => ({ importRef, action })));
    const body = { preview_hash, idempotency_key: 'test-key', clan_id: '8', decisions: JSON.stringify(decisions) };
    return { mock, req: { body, query: {}, file: { buffer, originalname: 'ho.ged' } } };
}

for (const [action, write] of [['create', /^INSERT INTO children/], ['merge', /^UPDATE people SET \?/]]) {
    test('GEDCOM ' + action + ' tăng một lần, gửi lại không tăng', async t => {
        const { mock, req } = await gedcomFixture(action, false);
        await check(t, mock, gedcom.commit, req, 8, 'gedcom_imported', 200);
        const replay = await check(t, mock, gedcom.commit, req, 8, null, 200);
        assert.equal(replay.body.replayed, true);
        assert.equal(mock.find(write).length, 1);
    });
    test('GEDCOM ' + action + ' rollback không tăng', async t => {
        const { mock, req } = await gedcomFixture(action, true);
        await check(t, mock, gedcom.commit, req, 8, null, 500);
        assert.equal(mock.find(write).length, 1);
        assert.equal(mock.find(/^ROLLBACK$/).length, 1);
    });
}

test('GEDCOM bỏ qua tất cả không tăng phiên bản cây', async t => {
    const { mock, req } = await gedcomFixture('skip', false);
    const res = await check(t, mock, gedcom.commit, req, 8, null, 200);
    assert.equal(res.body.skipped, 2);
    assert.equal(mock.find(/^INSERT INTO people/).length, 0);
});
