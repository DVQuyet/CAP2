process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const payment = require('../src/modules/payment/payment.controller');

const previous = { secret: process.env.SEPAY_WEBHOOK_SECRET, token: process.env.SEPAY_API_TOKEN };
test.before(() => { process.env.SEPAY_WEBHOOK_SECRET = 'mock-secret'; process.env.SEPAY_API_TOKEN = 'mock-token'; });
test.after(() => {
    for (const [name, value] of [['SEPAY_WEBHOOK_SECRET', previous.secret], ['SEPAY_API_TOKEN', previous.token]]) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    }
});

const order = (id, fields = {}) => ({
    id, order_code: `DH${id}00`, clan_id: id, plan_id: 2, provider: 'sepay', status: 'pending', billing_cycle: 'monthly',
    period_unit: 'month', period_months: 1, amount_vnd: 100000, created_at: new Date(), ...fields,
});

// Giả lập bảng payments vừa đủ cho các câu lệnh ở đường xác nhận tiền.
function setup(rows) {
    const saved = {};
    const byContent = (content) => rows.filter((row) => String(content).includes(row.order_code)).sort((a, b) => b.id - a.id);
    createMockDb((sql, params) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM payments pay INNER JOIN/.test(sql)) {
            const found = byContent(params[0]);
            return [/LIMIT 1/.test(sql) ? found.slice(0, 1) : found];
        }
        if (/FROM payments pay/.test(sql)) return [rows.filter((row) => row.order_code === params[0]).map((row) => ({ ...row }))];
        if (/^SELECT id FROM payments/.test(sql)) {
            const [id, transactionId, content] = params;
            return [rows.filter((row) => row.id !== id
                && ((transactionId && row.provider_transaction_id === transactionId) || String(content).includes(row.order_code)))];
        }
        if (/^SELECT status/.test(sql)) return [rows.filter((row) => row.id === params.at(-1))];
        if (/SET status = 'paid'/.test(sql)) {
            const row = rows.find(({ id }) => id === params.at(-1));
            row.status = 'paid';
            if (/provider_transaction_id = \?/.test(sql)) row.provider_transaction_id = params.at(-3);
        }
        if (/SET raw_response = JSON_MERGE_PATCH/.test(sql)) saved[params[1]] = JSON.parse(params[0]);
        if (/FROM subscriptions/.test(sql)) return [[]];
        return [{ affectedRows: 1 }];
    });
    return saved;
}

async function webhook(fields) {
    const res = mockRes();
    await payment.handleSepayWebhook({
        headers: { authorization: 'Apikey mock-secret' },
        body: { id: 9, content: 'CK DH500', transferType: 'in', transferAmount: 100000, referenceCode: 'FT1', ...fields },
    }, res);
    return res;
}

async function status(t, orderCode, transaction) {
    t.mock.method(global, 'fetch', async () => ({ ok: true, json: async () => ({ data: [transaction] }) }));
    const res = mockRes();
    await payment.getPaymentStatus({ user: { id: 1, role_id: 1 }, params: { orderCode } }, res);
    return res;
}

const both = { id: 'uuid-9', transaction_content: 'CK DH500 DH600', amount_in: 100000, reference_number: 'FT1', transfer_type: 'in' };

test('một lần chuyển ghi hai mã đơn: không đơn nào được ghi đã trả, tiền được lưu vào cả hai đơn', async () => {
    const rows = [order(5), order(6)];
    const saved = setup(rows);
    const res = await webhook({ content: 'CK DH500 DH600' });
    assert.equal(res.statusCode, 200);
    assert.ok(!res.body.purchase);
    assert.deepEqual(rows.map((row) => row.status), ['pending', 'pending']);
    assert.deepEqual(Object.keys(saved), ['5', '6']);
    assert.ok(saved[5].mismatched_transfers['9']);
});

test('đơn đã hủy có mã trong cùng nội dung cũng giữ dấu vết chuyển khoản', async () => {
    const saved = setup([order(5), order(6, { status: 'cancelled' })]);
    await webhook({ content: 'CK DH500 DH600' });
    assert.ok(saved[5].mismatched_transfers['9']);
    assert.ok(saved[6].cancelled_transfers['9']);
});

test('đối soát thấy giao dịch ghi hai mã đơn thì đơn vẫn chờ', async (t) => {
    const rows = [order(5), order(6)];
    const saved = setup(rows);
    const res = await status(t, 'DH500', both);
    assert.equal(res.body.payment.status, 'pending');
    assert.equal(res.body.payment.reconciliation.reason, 'ambiguous_transfer');
    assert.equal(res.body.payment.reconciliation.matched, false);
    assert.equal(rows[0].status, 'pending');
    assert.ok(saved[5].mismatched_transfers['uuid-9']);
});

test('giao dịch đã xác nhận một đơn thì không xác nhận được đơn khác', async (t) => {
    const rows = [order(5), order(6)];
    setup(rows);
    assert.ok((await webhook()).body.purchase);
    assert.equal(rows[0].provider_transaction_id, 'FT1');
    const res = await status(t, 'DH600', { ...both, transaction_content: 'CK DH600' });
    assert.equal(res.body.payment.status, 'pending');
    assert.equal(rows[1].status, 'pending');
});

test('nội dung chỉ có một mã thì xác nhận như thường, kể cả giao dịch không có mã tham chiếu', async () => {
    const rows = [order(5), order(6)];
    setup(rows);
    const res = await webhook({ referenceCode: undefined, id: undefined });
    assert.ok(res.body.purchase);
    assert.deepEqual(rows.map((row) => row.status), ['paid', 'pending']);
});
