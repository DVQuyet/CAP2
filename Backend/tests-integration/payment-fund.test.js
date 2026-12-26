// Khóa, hạn NULL và affectedRows trên DB thử: những phần DB giả không chứng minh được cho thanh toán và quỹ. Không gọi SePay.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { db, NAME_PREFIX, createTempClan, createTempAccount, cleanupAll } = require('./helpers/fixtures');
const { callController } = require('./helpers/controller');
const payment = require('../src/modules/payment/payment.controller');
const fund = require('../src/modules/fund/fund.controller');

const SECRET = crypto.randomBytes(12).toString('hex');
const previousSecret = process.env.SEPAY_WEBHOOK_SECRET;
let clanId;
let manager;

async function createPlan(cycle) {
    const code = `${NAME_PREFIX}${cycle}_${crypto.randomBytes(3).toString('hex')}`.toUpperCase();
    const [result] = await db.query(
        'INSERT INTO plans (code, name, price_vnd, billing_cycle, person_limit, account_limit, is_active) VALUES (?, ?, 100000, ?, 100, 10, 1)',
        [code, code, cycle]
    );
    return { id: result.insertId, code };
}

const createOrder = (plan) => callController(payment.createSepayPayment, { user: manager, body: { plan_code: plan.code } });
const ordersOf = async (plan) => (await db.query('SELECT * FROM payments WHERE clan_id = ? AND plan_id = ? ORDER BY id', [clanId, plan.id]))[0];
const subscription = async () => (await db.query('SELECT plan_id, status, expires_at FROM subscriptions WHERE clan_id = ?', [clanId]))[0][0];
const webhook = (order, fields = {}) => callController(payment.handleSepayWebhook, {
    body: {
        id: order.id, transferType: 'in', transferAmount: order.amount_vnd, content: `CK ${order.order_code}`, secret: SECRET, ...fields,
    },
});

test.before(async () => {
    process.env.SEPAY_WEBHOOK_SECRET = SECRET;
    clanId = await createTempClan('PAYFIX');
    manager = { ...await createTempAccount({ role: 'manager', clanId }), role_id: 2 };
});
test.after(async () => {
    if (previousSecret === undefined) delete process.env.SEPAY_WEBHOOK_SECRET;
    else process.env.SEPAY_WEBHOOK_SECRET = previousSecret;
    await cleanupAll();
    await db.end();
});

test('ba yêu cầu tạo đơn cùng lúc chỉ sinh một đơn; tiền ra không đổi đơn; hai webhook cùng lúc chỉ cộng hạn một lần', async () => {
    const plan = await createPlan('monthly');
    const created = await Promise.all([createOrder(plan), createOrder(plan), createOrder(plan)]);
    assert.deepEqual(created.map((res) => res.status).sort(), [200, 400, 400]);
    const [order, ...others] = await ordersOf(plan);
    assert.equal(others.length, 0);

    assert.equal((await webhook(order, { transferType: 'out' })).status, 200);
    assert.equal((await ordersOf(plan))[0].status, 'pending');
    assert.equal((await webhook(order, { transferAmount: 1000 })).status, 400);
    assert.doesNotMatch(JSON.stringify((await ordersOf(plan))[0].raw_response), new RegExp(SECRET));

    const paid = await Promise.all([webhook(order), webhook(order)]);
    assert.deepEqual(paid.map((res) => res.status), [200, 200]);
    const current = await subscription();
    assert.equal(current.plan_id, plan.id);
    const days = (new Date(current.expires_at) - Date.now()) / 86400000;
    assert.ok(days > 26 && days < 33, `hạn còn ${days} ngày, phải xấp xỉ 1 tháng`);
    const [saved] = await ordersOf(plan);
    assert.equal(saved.status, 'paid');
    assert.doesNotMatch(JSON.stringify(saved.raw_response), new RegExp(SECRET));

    await db.query("UPDATE payments SET status = 'refunded' WHERE id = ?", [order.id]);
    assert.equal((await webhook(order)).status, 200);
    assert.equal((await ordersOf(plan))[0].status, 'refunded');
    assert.deepEqual((await subscription()).expires_at, current.expires_at);
});

test('đơn gói trọn đời ghi hạn NULL ở cả đơn và gói', async () => {
    const plan = await createPlan('lifetime');
    assert.equal((await createOrder(plan)).status, 200);
    const [order] = await ordersOf(plan);
    assert.equal((await webhook(order)).status, 200);
    const [saved] = await ordersOf(plan);
    assert.equal(saved.status, 'paid');
    assert.equal(saved.period_expires_at, null);
    const current = await subscription();
    assert.deepEqual([current.plan_id, current.status, current.expires_at], [plan.id, 'active', null]);
});

test('sửa đợt thu không đổi gì vẫn 200, đợt thu không có trả 404; khoản đã từ chối không duyệt lại được', async () => {
    const [campaign] = await db.query('INSERT INTO fund_campaigns (clan_id, name, year) VALUES (?, ?, 2026)', [clanId, `${NAME_PREFIX}Quy`]);
    const body = { name: `${NAME_PREFIX}Quy` };
    const update = (id) => callController(fund.updateCampaign, { user: manager, params: { id }, body });
    assert.equal((await update(campaign.insertId)).status, 200);
    assert.equal((await update(campaign.insertId)).status, 200);
    assert.equal((await update(2147483647)).status, 404);

    const [contribution] = await db.query(
        "INSERT INTO event_contributions (clan_id, person_id, amount, status) VALUES (?, ?, 1000, 'pending')", [clanId, manager.personId]
    );
    const decide = (status) => callController(fund.approvePayment, { user: manager, body: { transaction_id: contribution.insertId, status } });
    assert.equal((await decide('rejected')).status, 200);
    assert.equal((await decide('approved')).status, 404);
    const [[row]] = await db.query('SELECT status FROM event_contributions WHERE id = ?', [contribution.insertId]);
    assert.equal(row.status, 'rejected');
});
