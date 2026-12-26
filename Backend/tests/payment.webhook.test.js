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

for (const [label, fields] of [['khớp tiền', {}], ['lệch tiền', { transferAmount: 1000 }]]) {
    test(`khóa bí mật trong nội dung webhook không được lưu vào raw_response, ${label}`, async () => {
        const mock = setup();
        const res = mockRes();
        const sent = { ...body, ...fields };
        await payment.handleSepayWebhook({
            headers: {},
            body: {
                ...sent, secret: SECRET, API_KEY: 'k1', secretKey: 'k2', access_token: 'k3', Authorization: 'k4',
                extra: { Secret: 'k5', 'api-key': 'k6', reference: 'giữ lại' }, items: [{ token: 'k7', id: 1 }],
            },
        }, res);
        assert.equal(res.statusCode, fields.transferAmount ? 400 : 200);
        const [write] = mock.find(/^UPDATE payments .*raw_response/);
        const saved = write.params.map((param) => { try { return JSON.parse(param); } catch (_) { return null; } })
            .find((param) => param && typeof param === 'object' && !(param instanceof Date));
        assert.deepEqual(saved.sepay_payload || saved.mismatched_transfers?.['123'], {
            ...sent, extra: { reference: 'giữ lại' }, items: [{ id: 1 }],
        });
    });
}

test('chuyển lệch tiền nhiều lần rồi chuyển đúng: giữ đủ các lần, gửi lại không nhân đôi', async () => {
    const mock = setup();
    for (const [id, transferAmount] of [[1, 40000], [2, 60000], [1, 40000]]) {
        assert.equal((await webhook({ id, transferAmount })).statusCode, 400);
    }
    const writes = mock.find(/^UPDATE payments SET raw_response/);
    // Ghi gộp vào nội dung đang có, không thay cả cột.
    for (const { sql } of writes) assert.match(sql, /JSON_MERGE_PATCH\(COALESCE\(raw_response/);
    assert.deepEqual(
        writes.map(({ params }) => Object.entries(JSON.parse(params[0]).mismatched_transfers)
            .map(([key, transfer]) => [key, transfer.transferAmount])),
        [[['1', 40000]], [['2', 60000]], [['1', 40000]]]
    );
    assert.equal((await webhook({ id: 3 })).statusCode, 200);
    assert.match(mock.find(/SET status = 'paid'/)[0].sql, /JSON_MERGE_PATCH\(COALESCE\(raw_response/);
});

test('gói trọn đời (period_months null) không bị đặt hạn 1 tháng', async () => {
    const mock = setup({ billing_cycle: 'lifetime', period_unit: 'lifetime', period_months: null });
    const res = await webhook();
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.purchase.period_months, null);
    const [paid] = mock.find(/SET status = 'paid'/);
    assert.deepEqual([paid.params[0], paid.params[2]], [null, null]);
    const [subscription] = mock.find(/INTO subscriptions/);
    assert.deepEqual([subscription.params[2], subscription.params[4]], [null, null]);
});

test('đơn cũ thiếu period_months vẫn tính 1 tháng hoặc 12 tháng theo chu kỳ', async () => {
    for (const [billing_cycle, months] of [['monthly', 1], ['yearly', 12]]) {
        const mock = setup({ billing_cycle, period_months: null });
        await webhook();
        assert.equal(mock.find(/INTO subscriptions/)[0].params[2], months);
    }
});

test('đơn bị xóa trước khi khóa được dòng: không báo đã kích hoạt gói', async (t) => {
    const previous = process.env.SEPAY_API_TOKEN;
    process.env.SEPAY_API_TOKEN = 'mock-api-token';
    t.after(() => {
        if (previous === undefined) delete process.env.SEPAY_API_TOKEN;
        else process.env.SEPAY_API_TOKEN = previous;
    });
    t.mock.method(global, 'fetch', async () => ({
        ok: true, json: async () => ({ data: [{ id: 1, transfer_type: 'in', amount_in: '100000.00', transaction_content: 'CK DH501' }] }),
    }));
    const row = { id: 5, order_code: 'DH501', clan_id: 7, plan_id: 2, provider: 'sepay', status: 'pending', amount_vnd: 100000, created_at: new Date() };
    const mock = createMockDb((sql) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM payments pay/.test(sql)) return [[{ ...row }]];
        return [[]];
    });
    const hook = await webhook();
    const status = mockRes();
    await payment.getPaymentStatus({ user: { id: 1, role_id: 1 }, params: { orderCode: 'DH501' } }, status);
    for (const res of [hook, status]) {
        assert.equal(res.statusCode, 404);
        assert.equal(res.body.success, false);
    }
    assert.equal(mock.find(/^ROLLBACK/).length, 2);
    assert.equal(activations(mock), 0);
});

test('SePay gửi lại webhook của đơn đã hoàn tiền không mở lại gói', async () => {
    const mock = setup({ status: 'refunded' });
    const res = await webhook();
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.ok(!res.body.purchase);
    assert.equal(activations(mock), 0);

    assert.equal(await payment.markPaymentAsPaid({ id: 5, clan_id: 7, plan_id: 2, amount_vnd: 100000 }, {}), undefined);
    assert.equal(activations(mock), 0);
});
