process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const manager = require('../src/modules/manager/member.controller');
const moderation = require('../src/modules/manager/moderation.controller');
const { RelationDraft } = require('../src/modules/genealogy/relationCommand.service');
const { assertCanManageAccount } = require('../src/modules/manager/managerClan.service');
const { invalidateAccountCache, getAccountAccess } = require('../src/middleware/authMiddleware');

const actor = { id: 4, role_id: 2 };
const member = {
    id: 8, account_id: 8, person_id: 11, email: 'an@example.org', account_email: 'an@example.org',
    role_id: 3, status: 'active', clan_id: 7, first_name: 'An', generation: 4, gender: 1, is_living: 1,
};
const request = (id, body = {}, user = actor) => ({ user, params: { id: String(id) }, body });
const changes = { email: 'new@example.org', role_id: 2, status: 'rejected', new_password: 'NewStrong4789!' };

function fixture(target = member, override = () => {}) {
    return createMockDb((sql, params) => {
        const result = override(sql, params);
        if (result) return result;
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM accounts WHERE email/.test(sql)) return [[]];
        if (/FROM accounts/.test(sql)) return [[{ ...target, password: 'secret', reset_token: 'old' }]];
        if (/FROM people WHERE id/.test(sql)) return [[{ id: target.person_id, surname: 'Mai', first_name: 'An' }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 7 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', account_limit: 10 }]];
        if (/^(INSERT|UPDATE|DELETE)/.test(sql)) return [{ affectedRows: 1 }];
        return [[]];
    });
}

for (const [label, id, role_id] of [['admin', 1, 1], ['manager khác', 5, 2], ['chính mình', 4, 2]]) {
    for (const handler of [manager.archiveMember, manager.updateMemberByManager, moderation.rejectUser, moderation.approveUser]) {
        test(handler.name + ' chặn manager tác động lên ' + label, async () => {
            const mock = fixture({ ...member, id, account_id: id, role_id, status: 'pending' });
            const res = mockRes();
            await handler(request(id, { status: 'rejected', birth_date: '2999-12-01' }), res);
            assert.equal(res.statusCode, 403);
            assert.equal(mock.find(/^(UPDATE|DELETE|INSERT)/).length, 0);
        });
    }
}

test('manager chỉ quản lý member cùng họ, admin vẫn quản lý manager khác họ', async () => {
    fixture();
    assert.equal((await assertCanManageAccount(request(8), 8)).ok, true);
    fixture({ ...member, clan_id: 12 });
    assert.equal((await assertCanManageAccount(request(8), 8)).status, 403);
    fixture({ ...member, clan_id: 12, role_id: 2 });
    assert.equal((await assertCanManageAccount({ user: { role_id: 1, id: 1 } }, 8)).ok, true);
});

test('duyệt member hợp lệ cập nhật quyền truy cập ngay', async () => {
    invalidateAccountCache();
    const target = { ...member, status: 'pending' };
    fixture(target, sql => {
        if (/^UPDATE accounts/.test(sql)) target.status = 'active';
    });
    await getAccountAccess(target.id);
    const res = mockRes();
    await moderation.approveUser(request(target.id), res);
    assert.equal(res.statusCode, 200);
    assert.equal((await getAccountAccess(target.id)).disabled, false);
});

test('bản lưu tài khoản chỉ chứa email, không đọc toàn bộ tài khoản', async () => {
    const mock = fixture();
    const res = mockRes();
    await manager.archiveMember(request(8), res);
    assert.equal(res.statusCode, 200);
    const [insert] = mock.find(/^INSERT INTO archived_members/);
    assert.deepEqual(JSON.parse(insert.params[4]), { email: member.email });
    assert.equal(mock.find(/SELECT \* FROM accounts/).length, 0);
});

test('kho lưu trữ chỉ trả email trong account_json kể cả bản lưu cũ', async () => {
    fixture(member, sql => {
        if (/FROM archived_members/.test(sql)) return [[{
            id: 5, email: member.email, account_json: { email: member.email, password: 'secret', otp: '123456' },
            first_name: 'Mai', person_json: { first_name: 'Mai', phone: 'private' },
        }]];
    });
    const res = mockRes();
    await manager.getArchivedMembers(request(8), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.items[0].account_json, { email: member.email });
    assert.equal(res.body.items[0].person_json.first_name, 'Mai');
    assert.equal(res.body.items[0].person_json.phone, undefined);
});

for (const handler of [manager.restoreArchivedMember, manager.deleteArchivedMemberPermanently, manager.deleteAllArchivedMembersPermanently]) {
    test(handler.name + ' không cho manager tác động tới tài khoản đặc quyền trong kho cũ', async () => {
        const mock = fixture({ ...member, role_id: 1 }, sql => {
            if (/FROM archived_members/.test(sql)) return [[{ id: 10, clan_id: 7, account_id: 8 }]];
        });
        const res = mockRes();
        await handler(request(10), res);
        assert.equal(res.statusCode, 403);
        assert.equal(mock.find(/^DELETE/).length, 0);
    });
}

test('ngày sai trả 400 trước mọi lệnh ghi tài khoản', async () => {
    const mock = fixture();
    const res = mockRes();
    await manager.updateMemberByManager(request(8, { ...changes, birth_date: '2999-01-01' }), res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'BIRTH_DATE_IN_FUTURE');
    assert.equal(mock.find(/^UPDATE accounts/).length, 0);
});

test('vai trò sai không được đổi email trước khi trả 400', async () => {
    const mock = fixture();
    const res = mockRes();
    await manager.updateMemberByManager(request(8, { email: changes.email, role_id: 1 }), res);
    assert.equal(res.statusCode, 400);
    assert.equal(mock.find(/^UPDATE accounts/).length, 0);
});

function fakeDraft(t, ok) {
    t.mock.method(RelationDraft, 'load', async () => ({
        updatePerson() {},
        evaluate: () => ({ ok, requiresConfirmation: !ok }),
        commit: async () => ({}),
    }));
}

test('quan hệ cần xác nhận trả 409, rollback và không ngắt phiên', async t => {
    fakeDraft(t, false);
    const mock = fixture();
    const req = request(8, changes);
    const disconnectAccount = t.mock.fn();
    req.app = { locals: { disconnectAccount } };
    const res = mockRes();
    await manager.updateMemberByManager(req, res);
    assert.equal(res.statusCode, 409);
    assert.equal(mock.find(/^ROLLBACK/).length, 1);
    assert.equal(mock.find(/^COMMIT|^UPDATE accounts/).length, 0);
    assert.equal(disconnectAccount.mock.callCount(), 0);
});

test('tài khoản, mật khẩu và hồ sơ dùng chung kết nối, ngắt phiên sau commit', async t => {
    fakeDraft(t, true);
    const mock = fixture();
    const poolWrites = [];
    const run = db.query;
    t.mock.method(db, 'query', (sql, params) => {
        if (/^\s*UPDATE/.test(sql)) poolWrites.push(sql);
        return run(sql, params);
    });
    const req = request(8, changes);
    const events = [];
    req.app = { locals: { disconnectAccount: () => events.push(mock.calls.at(-1).sql) } };
    const res = mockRes();
    await manager.updateMemberByManager(req, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(poolWrites, []);
    assert.equal(mock.find(/^UPDATE people/).length, 1);
    assert.equal(mock.find(/^UPDATE accounts .*password_changed_at/).length, 1);
    assert.equal(mock.find(/^BEGIN/).length, 1);
    assert.equal(mock.find(/^COMMIT/).length, 1);
    assert.deepEqual(events, ['COMMIT']);
});

test('danh sách quản lý ẩn pending, giữ người chưa có tài khoản', async () => {
    const mock = fixture();
    await manager.getAllMembers(request(8), mockRes());
    const [list] = mock.find(/FROM people p LEFT JOIN accounts/);
    assert.match(list.sql, /NOT EXISTS \(SELECT 1 FROM accounts .*person_id = p.id AND .*status = 'pending'/i);
});
