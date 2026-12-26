const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizePurchaseQuantity, buildPurchaseSummary } = require('../src/modules/billing/billing.service');

test('ưu tiên số kỳ tường minh, sau đó mới lấy số năm hoặc tháng theo gói', () => {
    const body = { years: '3', months: '7' };
    assert.equal(normalizePurchaseQuantity(body, { billing_cycle: 'YEARLY' }), 3);
    assert.equal(normalizePurchaseQuantity(body), 7);
    assert.equal(normalizePurchaseQuantity({ ...body, period_quantity: null, periodQuantity: '2', qty: 4 }), 2);
});

test('giới hạn 120 kỳ, bỏ phần lẻ và dự phòng một kỳ cho dữ liệu sai', () => {
    assert.equal(normalizePurchaseQuantity({ qty: 121 }), 120);
    assert.equal(normalizePurchaseQuantity({ quantity: '3.9' }), 3);
    for (const qty of [0, -2, Infinity, 'sai', null]) assert.equal(normalizePurchaseQuantity({ qty }), 1);
});

test('số kỳ nhỏ hơn một vẫn ra đơn một kỳ, không ra đơn 0 đồng', () => {
    const plan = { billing_cycle: 'monthly', price_vnd: '50000' };
    const result = buildPurchaseSummary(plan, normalizePurchaseQuantity({ quantity: 0.5 }, plan));
    assert.deepEqual([result.periodQuantity, result.periodMonths, result.totalAmountVnd], [1, 1, 50000]);
});

test('gói năm tính tiền theo năm, thời hạn theo tháng và giữ giới hạn lúc mua', () => {
    const plan = { billing_cycle: 'yearly', price_vnd: '150000', person_limit: '20', account_limit: '4' };
    const result = buildPurchaseSummary(plan, 2);
    plan.person_limit = 99;
    assert.deepEqual([result.periodQuantity, result.periodUnit, result.periodMonths], [2, 'year', 24]);
    assert.deepEqual([result.unitAmountVnd, result.totalAmountVnd], [150000, 300000]);
    assert.deepEqual([result.planSnapshot.person_limit, result.planSnapshot.account_limit], [20, 4]);
});

test('gói trọn đời thu đúng một lần, không có số tháng hết hạn', () => {
    const result = buildPurchaseSummary({ billing_cycle: 'lifetime', price_vnd: '500000' }, 12);
    assert.deepEqual([result.periodUnit, result.periodMonths, result.periodQuantity], ['lifetime', null, 1]);
    assert.equal(result.totalAmountVnd, 500000);
});
