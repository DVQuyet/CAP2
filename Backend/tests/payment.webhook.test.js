process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const payment = require('../src/modules/payment/payment.controller');

const SECRET = 'mock-webhook-secret';
// Đủ các trường SePay gửi khi có tiền vào.
const body = {
    id: 123, gateway: 'MBBank', transactionDate: '2026-12-26 09:00:00', accountNumber: '0001', code: null,
    content: 'CK DH501', transferType: 'in', transferAmount: 100000, referenceCode: 'FT501', description: '',
};
const previousSecret = process.env.SEPAY_WEBHOOK_SECRET;
test.before(() => { process.env.SEPAY_WEBHOOK_SECRET = SECRET; });
test.after(() => {
    if (previousSecret === undefined) delete process.env.SEPAY_WEBHOOK_SECRET;
    else process.env.SEPAY_WEBHOOK_SECRET = previousSecret;
});

function setup(fields = {}) {
    const row = {
        id: 5, order_code: 'DH501', clan_id: 7, plan_id: 2, status: 'pending', billing_cycle: 'monthly',
        period_unit: 'month', period_months: 1, amount_vnd: 100000, created_at: new Date(), ...fields,
    };
    return createMockDb((sql) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM payments pay|^SELECT status FROM payments/.test(sql)) return [[{ ...row }]];
        if (/FROM subscriptions/.test(sql)) return [[]];
        if (/SET status = 'paid'/.test(sql)) row.status = 'paid';
        return [{ affectedRows: 1 }];
    });
}

async function webhook(fields = {}, secret = SECRET) {
    const res = mockRes();
    await payment.handleSepayWebhook({ headers: { authorization: `Apikey ${secret}` }, body: { ...body, ...fields } }, res);
    return res;
}

const activations = (mock) => mock.find(/SET status = 'paid'|INTO subscriptions/).length;

test('sai secret bị từ chối trước khi đọc hay ghi DB', async () => {
    for (const transferType of ['in', 'out']) {
        const mock = setup();
        const res = await webhook({ transferType }, 'sai');
        assert.equal(res.statusCode, 401);
        assert.equal(mock.calls.length, 0);
    }
});

test('giao dịch tiền ra không đổi đơn, không kích hoạt gói và trả 200 để SePay không gửi lại', async () => {
    for (const fields of [{ transferType: 'out' }, { transferType: 'OUT' }, { transferType: undefined, transfer_type: 'out' }]) {
        const mock = setup();
        const res = await webhook(fields);
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.success, true);
        assert.ok(!res.body.purchase);
        assert.equal(mock.calls.length, 0);
    }
});

test('loại giao dịch lạ không kích hoạt gói và không báo thành công', async () => {
    const mock = setup();
    const res = await webhook({ transferType: 'unknown' });
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
    assert.equal(mock.calls.length, 0);
});

test('tiền vào kích hoạt gói một lần; SePay gửi lại không cộng hạn lần nữa', async () => {
    const mock = setup();
    const first = await webhook();
    assert.equal(first.statusCode, 200);
    assert.equal(first.body.purchase.amount_vnd, 100000);
    assert.equal(activations(mock), 2);
    const second = await webhook();
    assert.equal(second.statusCode, 200);
    assert.ok(!second.body.purchase);
    assert.equal(activations(mock), 2);
});

test('số tiền 0, âm hoặc không phải số bị từ chối', async () => {
    for (const transferAmount of [0, -1, 'hai']) {
        const mock = setup();
        const res = await webhook({ transferAmount });
        assert.equal(res.statusCode, 400);
        assert.equal(activations(mock), 0);
    }
});
