process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const billing = require('../src/modules/billing/billing.controller');

const FAILED = { success: false, message: 'Không nâng cấp thủ công được.' };
const plan = { id: 2, code: 'PRO', price_vnd: 100000, billing_cycle: 'monthly' };

// failure: câu SQL khớp mẫu này thì lỗi.
function setup(t, failure) {
    const log = t.mock.method(console, 'error', () => {});
    const mock = createMockDb((sql) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM plans/.test(sql)) return [[plan]];
        if (failure?.test(sql)) throw new Error('database unavailable');
        return [{ affectedRows: 1 }];
    });
    const getConnection = db.getConnection;
    const release = t.mock.fn();
    db.getConnection = async () => ({ ...await getConnection(), release });
    return { mock, release, log };
}

async function upgrade() {
    const res = mockRes();
    await billing.manualUpgradeClan({
        user: { id: 1, role_id: 1 }, params: { clanId: '7' }, body: { plan_code: 'PRO' }, headers: {},
    }, res);
    return res;
}

test('không lấy được kết nối vẫn trả lỗi chuẩn của nâng cấp thủ công', async (t) => {
    const { release, log } = setup(t);
    db.getConnection = async () => { throw new Error('database unavailable'); };
    const res = await upgrade();
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, FAILED);
    assert.equal(release.mock.callCount(), 0);
    assert.equal(log.mock.callCount(), 1);
});

test('rollback cũng lỗi thì vẫn trả lỗi chuẩn và trả kết nối đúng một lần', async (t) => {
    const { release } = setup(t, /INSERT INTO payments/);
    const getConnection = db.getConnection;
    db.getConnection = async () => ({
        ...await getConnection(), rollback: async () => { throw new Error('rollback failed'); },
    });
    const res = await upgrade();
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, FAILED);
    assert.equal(release.mock.callCount(), 1);
});

test('lỗi ghi trước commit thì rollback và trả kết nối', async (t) => {
    const { mock, release } = setup(t, /INSERT INTO payments/);
    const res = await upgrade();
    assert.equal(res.statusCode, 500);
    assert.equal(mock.find(/^COMMIT/).length, 0);
    assert.equal(mock.find(/^ROLLBACK/).length, 1);
    assert.equal(release.mock.callCount(), 1);
});

test('quản lý không xem được gói và lịch sử thanh toán của họ khác', async () => {
    const mock = createMockDb((sql) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
    });
    for (const method of ['getClanBilling', 'getClanPayments']) {
        const res = mockRes();
        await billing[method]({ user: { id: 8, role_id: 2 }, params: { clanId: '999' } }, res);
        assert.equal(res.statusCode, 403);
    }
    assert.equal(mock.find(/FROM subscriptions|FROM payments|UPDATE payments/).length, 0);
});

test('đọc lại gói lỗi sau khi đã commit không biến nâng cấp thành thất bại', async (t) => {
    const { mock, release, log } = setup(t, /FROM subscriptions/);
    const res = await upgrade();
    assert.equal(mock.find(/^COMMIT/).length, 1);
    assert.equal(mock.find(/^ROLLBACK/).length, 0);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { success: true, message: 'Đã nâng cấp gói thủ công.', billing: null });
    assert.equal(release.mock.callCount(), 1);
    assert.equal(log.mock.callCount(), 1);
});

test('đọc lại gói sau khi ghi không xin thêm kết nối của pool', async (t) => {
    const { mock } = setup(t);
    const poolQueries = [];
    const query = db.query;
    db.query = (sql, params) => { poolQueries.push(sql); return query(sql, params); };
    const res = await upgrade();
    assert.equal(res.statusCode, 200);
    assert.equal(mock.find(/FROM subscriptions/).length, 1);
    assert.deepEqual(poolQueries, []);
});

test('đọc lại gói vừa thêm bị lỗi vẫn báo thêm thành công', async (t) => {
    t.mock.method(console, 'error', () => {});
    createMockDb((sql) => {
        if (/FROM plans/.test(sql)) throw new Error('database unavailable');
        return [{ insertId: 9, affectedRows: 1 }];
    });
    const res = mockRes();
    await billing.createPlan({ body: { code: 'PRO', name: 'Pro', price_vnd: 100000, person_limit: 100, account_limit: 10 } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.plan.id, 9);
    assert.equal(res.body.plan.code, 'PRO');
});

test('chỉ đơn SePay đang chờ có mã QR, đúng số tiền và mã đơn', async (t) => {
    const names = { SEPAY_BANK_BIN: '970422', SEPAY_BANK_ACCOUNT: '0001' };
    const previous = Object.fromEntries(Object.keys(names).map((name) => [name, process.env[name]]));
    Object.assign(process.env, names);
    t.after(() => {
        for (const [name, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
    });
    createMockDb((sql) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM payments pay/.test(sql)) return [['pending', 'paid'].map((status, index) => ({
            id: index, provider: 'sepay', status, order_code: `DH7${index}`, amount_vnd: 120000,
        }))];
        return [{ affectedRows: 0 }];
    });
    const res = mockRes();
    await billing.getClanPayments({ user: { id: 1, role_id: 1 }, params: { clanId: '7' } }, res);
    const [pending, paid] = res.body.payments;
    assert.match(pending.qr_url, /970422-0001-.*amount=120000&addInfo=DH70/);
    assert.equal(paid.qr_url, null);
});
