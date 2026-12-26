// Duyệt tài khoản: giữ đúng vai trò của người đang chờ, đếm giới hạn gói trong khóa dòng họ.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const moderation = require('../src/modules/manager/moderation.controller');

const pending = { account_id: 8, id: 8, person_id: 11, clan_id: 7, role_id: 3, status: 'pending' };

function fixture(target) {
    return createMockDb((sql) => {
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', account_limit: 10 }]];
        if (/FROM clans/.test(sql)) return [[{ id: 7 }]];
        if (/FROM accounts/.test(sql)) return [[{ ...target }]];
        if (/^(UPDATE|INSERT)/.test(sql)) return [{ affectedRows: 1, insertId: 1 }];
        return [[]];
    });
}

async function approve(user) {
    const res = mockRes();
    await moderation.approveUser({ user, params: { id: '8' }, body: {}, app: { locals: {} } }, res);
    return res;
}

test('admin duyệt một quản lý đang chờ: tài khoản vẫn là quản lý', async () => {
    const mock = fixture({ ...pending, role_id: 2 });
    const res = await approve({ id: 1, role_id: 1 });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const [update] = mock.find(/^UPDATE accounts/);
    assert.doesNotMatch(update.sql, /SET .*role_id.* WHERE/);
    assert.deepEqual(update.params.map(Number), [8, 2]);
});

test('đếm giới hạn gói sau khi khóa dòng họ, trong cùng transaction với lệnh duyệt', async () => {
    const mock = fixture(pending);
    assert.equal((await approve({ id: 4, role_id: 2 })).statusCode, 200);
    const at = (re) => mock.calls.findIndex((call) => re.test(call.sql));
    const order = [at(/^BEGIN$/), at(/FROM clans WHERE id = \? .*FOR UPDATE/), at(/FROM subscriptions/),
        at(/^UPDATE accounts/), at(/^COMMIT$/)];
    assert.ok(order.every((position, index) => position > (order[index - 1] ?? -1)), JSON.stringify(order));
});

test('gói hết chỗ tài khoản: trả 403 kèm mã, không kích hoạt', async () => {
    const base = fixture(pending);
    const db = require('../src/config/db');
    const { query, getConnection } = db;
    const full = (sql, params) => (/COUNT\(/.test(sql) ? [[{ total: 10, count: 10, current_accounts: 10, current_people: 10 }]] : query(sql, params));
    db.query = async (sql, params) => full(sql, params);
    db.getConnection = async () => ({ ...(await getConnection()), query: db.query });
    const res = await approve({ id: 4, role_id: 2 });
    assert.equal(res.statusCode, 403, JSON.stringify(res.body));
    assert.equal(res.body.code, 'ACCOUNT_LIMIT_REACHED');
    assert.equal(base.find(/^UPDATE accounts/).length, 0);
});

test('từ chối tài khoản: khóa tài khoản khi xét quyền, ghi trong cùng transaction', async () => {
    const mock = fixture(pending);
    const res = mockRes();
    await moderation.rejectUser({ user: { id: 4, role_id: 2 }, params: { id: '8' }, body: {}, app: { locals: {} } }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const at = (re) => mock.calls.findIndex((call) => re.test(call.sql));
    const order = [at(/^BEGIN$/), at(/FROM accounts a .*FOR UPDATE/), at(/^UPDATE accounts SET status = 'rejected'/), at(/^COMMIT$/)];
    assert.ok(order.every((position, index) => position > (order[index - 1] ?? -1)), JSON.stringify(order));
});

const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');

for (const handler of [moderation.approveProfileUpdate, moderation.rejectProfileUpdate]) {
    test(`${handler.name}: hồ sơ bị chuyển sang họ khác ngay trước khi ghi thì quản lý họ cũ nhận 409`, async () => {
        const state = seedTwoClans(createSqliteDb());
        state.sqlite.exec("UPDATE people SET pending_bio = 'Tiểu sử mới', moderation_status = 'pending' WHERE id = 112");
        const body = { reason: 'Chưa phù hợp' };
        state.before = (sql) => {
            if (/^UPDATE people/.test(sql)) state.sqlite.exec('UPDATE people SET clan_id = 7 WHERE id = 112');
        };
        assert.equal((await call(state, handler, 20, { params: { id: '112' }, body })).statusCode, 409);
        assert.deepEqual(state.all('SELECT bio, pending_bio, moderation_status FROM people WHERE id = 112'),
            [{ bio: null, pending_bio: 'Tiểu sử mới', moderation_status: 'pending' }]);
        state.before = null;
        assert.equal((await call(state, handler, 77, { params: { id: '112' }, body })).statusCode, 200, 'quản lý họ mới vẫn xử lý được');
    });
}
