// Mua gói khi đang có đơn chờ: mở lại đơn cũ, thay đơn cũ, và khi máy chủ báo có đơn chờ (400 kèm đơn).
import test from "node:test";
import assert from "node:assert/strict";
import { find, mount, stubModule, translate } from "./helpers.reactHarness.js";

const calls = [];
let createReply;
stubModule("api/billingService.js", { manualUpgradeClan: async () => ({}) });
stubModule("api/paymentService.js", {
  createSepayPayment: async (payload) => { calls.push(["create", payload.plan_code]); return createReply(); },
  getPaymentStatus: async () => ({}),
  cancelPendingPayment: async (id) => { calls.push(["cancel", id]); },
});
const { default: useBillingPayments } = await import("../src/features/billing-payment/hooks/useBillingPayments.js");
const { getBillingStatus } = await import("../src/features/billing-payment/model/billingStatus.js");
const { default: BillingPlans } = await import("../src/features/billing-payment/components/BillingPlans.jsx");

const basic = { id: 1, code: "BASIC", name: "Basic", price_vnd: 50000, billing_cycle: "monthly" };
const pro = { id: 2, code: "PRO", name: "Pro", price_vnd: 99000, billing_cycle: "monthly" };
const order = { id: 9, status: "pending", plan_code: "PRO", period_quantity: 1, amount_vnd: 99000, order_code: "DH9", created_at: new Date().toISOString() };
const labels = { getPlanNameText: (plan) => plan.name || plan.plan_code, getPlanPeriodUnit: () => "tháng" };

function setup({ payments = [], confirm = async () => true, reloaded = [], billing = null }) {
  calls.length = 0;
  createReply = async () => ({ order_code: "DH10", amount_vnd: 50000 });
  const seen = {};
  const set = (name) => (value) => { seen[name] = value; };
  const data = {
    clanId: 3, isAdmin: false, paymentDialog: null, setMessage: set("message"), setPaymentDialog: set("dialog"),
    setSelectedPayment: set("selected"), loadBillingForClan: async () => ({ payments: reloaded }),
  };
  const view = mount(() => useBillingPayments(translate, confirm, data, getBillingStatus(billing, payments), labels));
  return { seen, buy: (plan) => view.result.handleCreateSepayPayment(plan) };
}

test("mua đúng gói đang chờ: mở lại đơn, không tạo đơn mới", async () => {
  const { seen, buy } = setup({ payments: [order] });
  await buy(pro);
  assert.deepEqual(calls, []);
  assert.equal(seen.dialog.orderCode, "DH9");
  assert.match(seen.message, /pendingExists/);
});

test("mua gói khác: hỏi trước rồi hủy đơn cũ và tạo đơn mới; không đồng ý thì giữ đơn cũ", async () => {
  const { seen, buy } = setup({ payments: [order] });
  await buy(basic);
  assert.deepEqual(calls, [["cancel", 9], ["create", "BASIC"]]);
  assert.equal(seen.dialog.orderCode, "DH10");
  assert.equal(seen.selected, null);

  const kept = setup({ payments: [order], confirm: async () => false });
  await kept.buy(basic);
  assert.deepEqual(calls, []);
  assert.equal(kept.seen.selected, order);
});

test("gói thấp hơn gói đang dùng: báo ngay, không hủy đơn đang chờ", async () => {
  const { seen, buy } = setup({ payments: [order], billing: { status: "active", plan_code: "PRO", expires_at: null } });
  await buy(basic);
  assert.deepEqual(calls, []);
  assert.match(seen.message, /downgradeError/);
});

test("máy chủ báo đã có đơn chờ (tạo ở máy khác): tải lại và mở đơn đó thay vì báo lỗi", async () => {
  const { seen, buy } = setup({ reloaded: [order] });
  createReply = async () => { throw Object.assign(new Error("đang có giao dịch chờ"), { status: 400, data: { payment: { id: 9, order_code: "DH9", status: "pending" } } }); };
  await buy(pro);
  assert.equal(seen.selected, order);
  assert.equal(seen.dialog.orderCode, "DH9");
  assert.match(seen.message, /pendingExists/);
});

test("nút mua vẫn bấm được khi có đơn chờ; gói của đơn chờ ghi rõ là đang chờ", () => {
  const status = getBillingStatus(null, [order]);
  const props = { ...labels, ...status, t: translate, plans: [basic, pro], purchaseQuantities: {}, getPlanDescriptionText: () => "" };
  const page = BillingPlans(props);
  const buttons = [basic, pro].map((plan) => {
    const actions = find(page, (node) => node.props.plan === plan);
    return find(actions.type(actions.props), (node) => node.type === "button");
  });
  assert.deepEqual(buttons.map((button) => Boolean(button.props.disabled)), [false, false]);
  assert.deepEqual(buttons.map((button) => button.props.children), ["billingPayment.plans.upgradeNow", "billingPayment.plans.pending"]);
});
