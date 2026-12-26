process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const payment = require('../src/modules/payment/payment.controller');

const user = { id: 1, role_id: 1 };
const params = { paymentId: '5', orderCode: 'DH501' };
const body = { id: 123, transferAmount: 100000, content: 'CK DH501', secret: 'mock-webhook-secret' };
const paidAt = new Date('2026-11-01');
const previousSecret = process.env.SEPAY_WEBHOOK_SECRET;
test.before(() => { process.env.SEPAY_WEBHOOK_SECRET = body.secret; });
test.after(() => {
    if (previousSecret === undefined) delete process.env.SEPAY_WEBHOOK_SECRET;
    else process.env.SEPAY_WEBHOOK_SECRET = previousSecret;
});

function setup({ status = 'pending', expired = false, current = 'paid', cancelled = 0 } = {}) {
    const row = {
        id: 5, order_code: params.orderCode, clan_id: 7, plan_id: 2, status, amount_vnd: 100000,
        created_at: new Date(Date.now() - (expired ? 90000000 : 0)), paid_at: null,
    };
    return createMockDb((sql) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM payments pay|^SELECT id, clan_id, status/.test(sql)) return [[{ ...row }]];
        if (/^SELECT .*FROM payments WHERE id/.test(sql)) return [[{ status: current, paid_at: paidAt }]];
        if (/^UPDATE payments SET status = 'cancelled'.*WHERE id/.test(sql)) return [{ affectedRows: cancelled }];
        return [{ affectedRows: 1 }];
    });
}

function checkCancel(mock) {
    const writes = mock.find(/^UPDATE payments SET status = 'cancelled'.*WHERE id/);
    assert.equal(writes.length, 1);
    assert.match(writes[0].sql, /WHERE id = \? AND status = 'pending'/);
}

for (const expired of [false, true]) {
    test('hủy đơn không ghi đè paid và không báo hủy thành công, quá hạn = ' + expired, async () => {
        const mock = setup({ expired });
        const res = mockRes();
        await payment.cancelPendingPayment({ user, params }, res);
        checkCancel(mock);
        assert.equal(res.statusCode, 400);
        assert.equal(res.body.success, false);
    });
}

test('kiểm tra đơn quá hạn trả trạng thái đã được webhook cập nhật khi hủy hụt', async () => {
    const mock = setup({ expired: true });
    const res = mockRes();
    await payment.getPaymentStatus({ user, params }, res);
    checkCancel(mock);
    assert.equal(res.body.payment.status, 'paid');
    assert.equal(res.body.payment.paid_at, paidAt);
});

test('đơn còn chờ được hủy thành công khi cập nhật đúng một dòng', async () => {
    const mock = setup({ cancelled: 1 });
    const res = mockRes();
    await payment.cancelPendingPayment({ user, params }, res);
    checkCancel(mock);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
});

test('đơn vừa hết hạn giữ từng mã chuyển khoản riêng và dùng lại cùng khóa khi webhook gửi trùng', async () => {
    const mock = setup({ expired: true, cancelled: 1 });
    for (const id of [123, 124, 123]) {
        const res = mockRes();
        await payment.handleSepayWebhook({ headers: {}, body: { ...body, id } }, res);
        assert.equal(res.statusCode, 200);
    }
    const writes = mock.find(/^UPDATE payments SET raw_response/);
    const keys = writes.map(({ params }) => Object.keys(JSON.parse(params[0]).cancelled_transfers));
    assert.deepEqual(keys, [['123'], ['124'], ['123']]);
    assert.equal(mock.find(/INTO subscriptions/).length, 0);
});

test('webhook quá hạn không hủy hoặc sửa dữ liệu của đơn vừa được trả tiền', async () => {
    const mock = setup({ expired: true });
    const res = mockRes();
    await payment.handleSepayWebhook({ headers: {}, body }, res);
    checkCancel(mock);
    assert.equal(res.statusCode, 200);
    assert.equal(mock.find(/SET raw_response/).length, 0);
});

for (const status of ['cancelled', 'pending']) {
    test('lưu tiền vào đơn đã hủy để đối soát kể cả khi trạng thái lúc đầu là ' + status, async () => {
        const mock = setup({ status, current: 'cancelled' });
        const res = mockRes();
        await payment.handleSepayWebhook({ headers: {}, body }, res);
        const updates = mock.find(/^UPDATE payments SET raw_response/);
        assert.equal(updates.length, 1);
        const [write] = updates;
        assert.match(write.sql, /WHERE id = \? AND status = 'cancelled'/);
        assert.match(write.sql, /JSON_(MERGE_PATCH|SET|ARRAY_APPEND)/);
        const values = JSON.stringify(write.params);
        assert.match(values, /123/);
        assert.match(values, /100000/);
        assert.match(values, /DH501/);
        assert.doesNotMatch(values, /mock-webhook-secret/);
        assert.equal(mock.find(/SET status = 'paid'|INTO subscriptions/).length, 0);
        assert.equal(res.statusCode, 200);
        assert.ok(!res.body.purchase);
        if (status === 'pending') assert.equal(mock.find(/^COMMIT/).length, 1);
    });
}
