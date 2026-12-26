process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const members = require('../src/modules/manager/member.controller');
const { assertCanManagePersonId, loadTreeEditKeyTargets } = require('../src/modules/manager/managerClan.service');
const { RelationDraft } = require('../src/modules/genealogy/relationCommand.service');

const user = { id: 4, role_id: 2 };
const body = { first_name: 'An', email: 'an@example.org', password: 'NewStrong4789!' };
const req = { user, params: { id: '8' }, body };

function fixture(t, options = {}) {
    t.mock.method(console, 'error', () => {});
    const mock = createMockDb(sql => {
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM clans WHERE id/.test(sql)) return [[{ id: 7 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', account_limit: 4, person_limit: 5 }]];
        if (/AS current_people/.test(sql)) return [[{ current_people: options.full ? 5 : 1 }]];
        if (/AS current_accounts/.test(sql)) return [[{ current_accounts: options.accountsFull ? 4 : 1 }]];
        if (/FROM families WHERE|FROM children WHERE/.test(sql)) return [options.related ? [{ id: 3 }] : []];
        if (/FROM accounts WHERE email/.test(sql)) return [options.duplicate ? [{ id: 9 }] : []];
        if (/^INSERT INTO people/.test(sql)) return [{ insertId: 51 }];
        if (/^INSERT INTO accounts/.test(sql)) {
            if (options.fail) throw Object.assign(Error('duplicate'), { code: 'ER_DUP_ENTRY' });
            return [{ insertId: 23 }];
        }
        if (/FROM archived_members/.test(sql)) {
            return [[{ id: 8, account_id: 10, clan_id: 7, person_json: { id: 51 } }]];
        }
        if (/FROM people WHERE id/.test(sql)) return [[{ id: 51, clan_id: 12 }]];
        if (/FROM accounts a INNER JOIN people p .*WHERE a.id =/.test(sql)) {
            const clan_id = options.sameClan ? 7 : 12;
            return [[{ role_id: 3, account_id: 8, clan_id, person_id: 53, status: 'pending', email: 'other@example.org' }]];
        }
        if (/FROM accounts a LEFT JOIN people p .*WHERE a.id =/.test(sql)) {
            return [[{ role_id: 3, account_id: 8, clan_id: 7, person_id: 51 }]];
        }
    });
    const poolWrites = [];
    const run = db.query;
    db.query = (sql, params) => {
        if (/^\s*INSERT/.test(sql)) poolWrites.push(sql);
        return run(sql, params);
    };
    const getConnection = db.getConnection;
    db.getConnection = async () => ({
        ...await getConnection(),
        release: () => mock.calls.push({ sql: 'RELEASE' }),
    });
    return { ...mock, poolWrites };
}

test('lỗi tạo tài khoản sau khi đã ghi người phải rollback và trả kết nối', async t => {
    const f = fixture(t, { fail: true });
    const res = mockRes();
    await members.createMember(req, res);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(f.find(/^(BEGIN|INSERT|ROLLBACK|COMMIT|RELEASE)\b/).map(c => c.sql.split(' ')[0]),
        ['BEGIN', 'INSERT', 'INSERT', 'ROLLBACK', 'RELEASE']);
    assert.deepEqual(f.poolWrites, []);
});

for (const password of ['', body.password]) {
    test('tạo thành viên ' + (password ? 'có' : 'không có') + ' tài khoản giữ JSON, ghi chung transaction', async t => {
        const f = fixture(t);
        const res = mockRes();
        await members.createMember({ user, body: { ...body, password } }, res);
        assert.equal(res.statusCode, 201);
        assert.deepEqual(res.body, {
            success: true, message: 'Đã tạo thành viên mới (đã kích hoạt)',
            account_id: password ? 23 : null, person_id: 51,
        });
        assert.deepEqual(f.poolWrites, []);
        assert.deepEqual(f.find(/^(BEGIN|ROLLBACK|COMMIT|RELEASE)\b/).map(c => c.sql), ['BEGIN', 'COMMIT', 'RELEASE']);
        assert.equal(f.find(/^INSERT INTO accounts/).length, password ? 1 : 0);
        if (password) assert.equal(f.find(/^INSERT INTO accounts/)[0].params[2], 51);
    });
}

test('hồ sơ không kèm tài khoản vẫn phải kiểm giới hạn người', async t => {
    const f = fixture(t, { full: true });
    const res = mockRes();
    await members.createMember({ user, body: { first_name: 'An' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'PERSON_LIMIT_REACHED');
    assert.equal(f.find(/^INSERT/).length, 0);
});

test('email trùng có thông báo tiếng Việt có dấu', async t => {
    fixture(t, { duplicate: true });
    const res = mockRes();
    await members.createMember(req, res);
    assert.equal(res.body.message, 'Email đã tồn tại trong hệ thống');
});

test('kiểm quyền trên đúng hồ sơ chi tiết trả về khi tài khoản đã đổi họ', async t => {
    fixture(t);
    const res = mockRes();
    await members.getMemberDetail(req, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.member, undefined);
});

test('ngày sinh tương lai bị chặn trước khi ghi hồ sơ mới', async t => {
    const f = fixture(t);
    const res = mockRes();
    await members.createMember({ user, body: { first_name: 'An', birth_date: '2999-01-01' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'BIRTH_DATE_IN_FUTURE');
    assert.equal(f.find(/^INSERT/).length, 0);
});

test('khóa dòng họ trước khi kiểm số tài khoản và rollback nếu hết chỗ', async t => {
    const f = fixture(t, { accountsFull: true });
    const res = mockRes();
    await members.createMember(req, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'ACCOUNT_LIMIT_REACHED');
    assert.deepEqual(f.find(/BEGIN|ROLLBACK|RELEASE|^INSERT/).map(c => c.sql), ['BEGIN', 'ROLLBACK', 'RELEASE']);
    const [lock] = f.find(/FROM clans WHERE id .*FOR UPDATE/);
    assert.ok(lock && f.calls.indexOf(lock) < f.calls.indexOf(f.find(/AS current_accounts/)[0]));
});

for (const handler of [members.deleteArchivedMemberPermanently, members.deleteAllArchivedMembersPermanently,
    members.restoreArchivedMember]) {
    test(handler.name + ' chặn hồ sơ đã chuyển họ và không còn tài khoản', async t => {
        const f = fixture(t);
        const res = mockRes();
        await handler(req, res);
        assert.equal(res.statusCode, 403);
        assert.equal(f.find(/^DELETE/).length, 0);
        assert.equal(f.find(/FROM people WHERE id .*FOR UPDATE/).length, 1);
        assert.deepEqual(f.find(/ROLLBACK|RELEASE/).map(c => c.sql), ['ROLLBACK', 'RELEASE']);
    });
}

test('khóa quyền sửa và hồ sơ trả thông báo có dấu', async t => {
    fixture(t);
    const res = mockRes();
    await members.createTemporaryTreeEditKey(req, res);
    assert.match(res.body.message, /không hợp lệ/);
    assert.match((await loadTreeEditKeyTargets(req, [55])).message, /Không tìm thấy/);
    assert.match((await assertCanManagePersonId(req, 51)).message, /cùng dòng họ/);
    assert.match((await assertCanManagePersonId(req, -1)).message, /không hợp lệ/);
});

for (const handler of [members.createTemporaryTreeEditKey, members.getActiveTreeEditKeys]) {
    test(handler.name + ' lỗi hệ thống trả tiếng Việt có dấu', async t => {
        fixture(t);
        db.query = async () => { throw Error('nội bộ'); };
        const res = mockRes();
        await handler({ user, body: { member_account_ids: [8] } }, res);
        assert.equal(res.statusCode, 500);
        assert.match(res.body.message, /^Lỗi .*khóa/);
    });
}

for (const mode of ['marriage', 'bloodline']) {
    test('kiểm tra quyền và ghi quan hệ ' + mode + ' trong cùng giao dịch', async t => {
        const f = fixture(t);
        t.mock.method(RelationDraft, 'load', async () => ({
            setParents() {},
            evaluate: () => ({ ok: false, requiresConfirmation: true, message: 'Xác nhận' }),
        }));
        const res = mockRes();
        await members.updateMemberRelations({ ...req, body: { mode } }, res);
        assert.equal(res.statusCode, 409);
        const order = [/^SET TRANSACTION ISOLATION LEVEL READ COMMITTED/, /^BEGIN/, /FROM accounts .*FOR UPDATE/];
        order.forEach((step, index) => assert.match(f.calls[index].sql, step));
        assert.deepEqual(f.find(/^(BEGIN|COMMIT|ROLLBACK|RELEASE)\b/).map(c => c.sql), ['BEGIN', 'ROLLBACK', 'RELEASE']);
    });
}

test('kích hoạt tài khoản phải kiểm giới hạn trên kết nối đã khóa họ', async t => {
    const f = fixture(t, { sameClan: true, accountsFull: true });
    const res = mockRes();
    db.query = async () => { throw Error('Không được kiểm giới hạn qua pool'); };
    await members.updateMemberByManager({ ...req, body: { status: 'active' } }, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'ACCOUNT_LIMIT_REACHED');
    assert.equal(f.find(/FROM clans WHERE id .*FOR UPDATE/).length, 1);
    assert.deepEqual(f.find(/BEGIN|ROLLBACK|RELEASE|^UPDATE/).map(c => c.sql), ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('admin không chuyển dòng họ cho người còn quan hệ trong cây', async t => {
    const f = fixture(t, { sameClan: true, related: true });
    const res = mockRes();
    await members.updateMemberByManager({ user: { id: 1, role_id: 1 }, params: { id: '8' }, body: { clan_id: 12 } }, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /còn quan hệ/);
    assert.equal(f.find(/^UPDATE/).length, 0);
    assert.equal(f.find(/^ROLLBACK/).length, 1);
});
