process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const payment = require('../src/modules/payment/payment.controller');

const previousToken = process.env.SEPAY_API_TOKEN;
test.before(() => { process.env.SEPAY_API_TOKEN = 'mock-api-token'; });
test.after(() => {
    if (previousToken === undefined) delete process.env.SEPAY_API_TOKEN;
    else process.env.SEPAY_API_TOKEN = previousToken;
});

async function askStatus(t, fetchImpl, current = 'pending') {
    const row = {
        id: 5, order_code: 'DH501', clan_id: 7, plan_id: 2, provider: 'sepay', status: 'pending',
        amount_vnd: 100000, created_at: new Date(),
    };
    createMockDb((sql) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'present' }]];
        if (/FROM payments pay/.test(sql)) return [[row]];
        if (/^SELECT status, paid_at/.test(sql)) return [[{ status: current }]];
        return [{ affectedRows: 0 }];
    });
    t.mock.method(console, 'error', () => {});
    const fetchMock = t.mock.method(global, 'fetch', fetchImpl);
    const res = mockRes();
    await payment.getPaymentStatus({ user: { id: 1, role_id: 1 }, params: { orderCode: 'DH501' } }, res);
    return { res, fetchMock };
}

test('mạng tới SePay lỗi: vẫn trả trạng thái đang có, ghi rõ chưa đối soát được', async (t) => {
    const { res } = await askStatus(t, async () => { throw new TypeError('fetch failed'); });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.payment.status, 'pending');
    assert.equal(res.body.payment.reconciliation.checked, false);
    assert.equal(res.body.payment.reconciliation.reason, 'api_error');
    assert.doesNotMatch(JSON.stringify(res.body), /fetch failed|mock-api-token/);
});

test('lệnh gọi SePay có hạn chờ; quá hạn thì trả trạng thái đang có', async (t) => {
    t.mock.method(AbortSignal, 'timeout', (ms) => {
        assert.ok(ms > 0 && ms <= 10000);
        return AbortSignal.abort(new DOMException('quá hạn', 'TimeoutError'));
    });
    const { res, fetchMock } = await askStatus(t, async (url, options) => {
        options.signal?.throwIfAborted();
        throw new Error('gọi không có hạn chờ');
    });
    assert.ok(fetchMock.mock.calls[0].arguments[1].signal instanceof AbortSignal);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.payment.reconciliation.checked, false);
});

test('SePay trả nội dung hỏng thì không báo là đã đối soát', async (t) => {
    const { res } = await askStatus(t, async () => ({ ok: true, json: async () => { throw new SyntaxError('html'); } }));
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.payment.reconciliation.checked, false);
});

test('webhook xác nhận đơn trong lúc chờ SePay thì trả trạng thái mới', async (t) => {
    const { res } = await askStatus(t, async () => { throw new TypeError('fetch failed'); }, 'paid');
    assert.equal(res.body.payment.status, 'paid');
});
