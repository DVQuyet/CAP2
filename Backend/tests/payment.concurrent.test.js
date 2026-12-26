process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const payment = require('../src/modules/payment/payment.controller');

const admin = { id: 1, role_id: 1 };
const manager = { id: 8, role_id: 2 };
const row = {
    id: 5, order_code: 'DH501', clan_id: 7, plan_id: 2, provider: 'sepay',
    amount_vnd: 100000, period_months: 1, status: 'pending', created_at: new Date(),
};

// Giả lập khóa độc quyền: câu FOR UPDATE đầu tiên của mỗi transaction chờ transaction trước kết thúc.
function setup(t, handler) {
    const mock = createMockDb((sql, params) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM plans/.test(sql)) return [[{ id: 2, code: 'PRO', price_vnd: 100000, billing_cycle: 'monthly' }]];
        if (/^SELECT id FROM clans/.test(sql) && params[0] === row.clan_id) return [[{ id: row.clan_id }]];
        return handler(sql, params);
    });
    const getConnection = db.getConnection;
    const release = t.mock.fn();
    let lockFree = Promise.resolve();
    t.mock.method(db, 'getConnection', async () => {
        const connection = await getConnection();
        let unlock;
        const end = (method) => async () => { await connection[method](); unlock?.(); };
        return {
            ...connection,
            release,
            commit: end('commit'),
            rollback: end('rollback'),
            async query(sql, params) {
                if (/FOR UPDATE/.test(sql) && !unlock) {
                    const previous = lockFree;
                    lockFree = new Promise((resolve) => { unlock = resolve; });
                    await previous;
                }
                return connection.query(sql, params);
            },
        };
    });
    return { mock, release };
}

async function create() {
    const res = mockRes();
    await payment.createSepayPayment({ user: admin, body: { clan_id: 7, plan_code: 'PRO' } }, res);
    return res;
}

test('hai yêu cầu tạo đơn cùng lúc chỉ sinh một đơn chờ', async (t) => {
    let pending = null;
    const { mock, release } = setup(t, (sql, params) => {
        if (/FROM payments/.test(sql)) return [pending ? [pending] : []];
        if (/INSERT INTO payments/.test(sql)) {
            pending = { id: 5, order_code: params[3], status: 'pending' };
            return [{ insertId: 5 }];
        }
    });
    const results = await Promise.all([create(), create()]);
    assert.equal(mock.find(/INSERT INTO payments/).length, 1);
    assert.deepEqual(results.map((res) => res.statusCode).sort(), [200, 400]);
    assert.deepEqual(results.find((res) => res.statusCode === 400).body.payment, pending);
    assert.equal(release.mock.callCount(), 2);
});

test('tạo đơn cho dòng họ không tồn tại trả 404, không ghi đơn', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { mock } = setup(t, (sql) => {
        if (/INSERT INTO payments/.test(sql)) throw Object.assign(new Error('foreign key'), { code: 'ER_NO_REFERENCED_ROW_2' });
    });
    const res = mockRes();
    await payment.createSepayPayment({ user: admin, body: { clan_id: 999999, plan_code: 'PRO' } }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.message, 'Không tìm thấy dòng họ.');
    assert.equal(mock.find(/INSERT INTO payments/).length, 0);
});

test('tạo đơn lỗi khi ghi thì rollback, trả kết nối và không lộ lỗi DB', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { mock, release } = setup(t, (sql) => {
        if (/INSERT INTO payments/.test(sql)) throw new Error('database unavailable');
    });
    const res = await create();
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { success: false, message: 'Không tạo được thanh toán SePay.' });
    assert.equal(mock.find(/^ROLLBACK/).length, 1);
    assert.equal(mock.find(/^COMMIT/).length, 0);
    assert.equal(release.mock.callCount(), 1);
});

test('hai webhook cùng đọc thấy đơn đang chờ chỉ kích hoạt gói một lần', async (t) => {
    const previous = process.env.SEPAY_WEBHOOK_SECRET;
    process.env.SEPAY_WEBHOOK_SECRET = 'mock-webhook-secret';
    t.after(() => {
        if (previous === undefined) delete process.env.SEPAY_WEBHOOK_SECRET;
        else process.env.SEPAY_WEBHOOK_SECRET = previous;
    });
    let status = 'pending';
    const { mock, release } = setup(t, (sql) => {
        if (/FROM payments pay/.test(sql)) return [[{ ...row }]];
        if (/SELECT status FROM payments WHERE id = \? FOR UPDATE/.test(sql)) return [[{ status }]];
        if (/SET status = 'paid'/.test(sql)) status = 'paid';
    });
    const req = {
        headers: { authorization: 'Apikey mock-webhook-secret' },
        body: { id: 123, transferType: 'in', transferAmount: 100000, content: 'CK DH501' },
    };
    const responses = [mockRes(), mockRes()];
    await Promise.all(responses.map((res) => payment.handleSepayWebhook(req, res)));
    assert.deepEqual(responses.map((res) => res.statusCode), [200, 200]);
    assert.equal(mock.find(/SET status = 'paid'/).length, 1);
    assert.equal(mock.find(/INTO subscriptions/).length, 1);
    assert.equal(release.mock.callCount(), 2);
});

test('quản lý không xem hay hủy được đơn của dòng họ khác', async (t) => {
    const { mock } = setup(t, (sql) => {
        if (/FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/^SELECT .*FROM payments/.test(sql)) return [[{ ...row, clan_id: 999 }]];
    });
    for (const method of ['cancelPendingPayment', 'getPaymentStatus']) {
        const res = mockRes();
        await payment[method]({ user: manager, params: { paymentId: '5', orderCode: 'DH501' } }, res);
        assert.equal(res.statusCode, 403);
        assert.ok(!res.body.payment);
    }
    assert.equal(mock.find(/^UPDATE payments .*WHERE id/).length, 0);
});
