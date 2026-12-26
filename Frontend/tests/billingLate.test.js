// Trang gói dịch vụ: phản hồi về muộn của dòng họ khác hoặc của đơn khác không được ghi vào màn hình đang xem.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, memoryStorage, mount, settle, stubModule, translate } from "./helpers.reactHarness.js";

globalThis.localStorage = memoryStorage({ role_id: "1" });
const pending = {};
const calls = [];
const wait = (key) => { calls.push(key); pending[key] = deferred(); return pending[key].promise; };
stubModule("features/billing-payment/model/billingRole.js", { getCurrentUserRole: () => "admin" });
stubModule("features/billing-payment/model/initialBilling.js", {
  loadInitialBilling: async () => ({ clans: [{ id: 1 }, { id: 2 }, { id: 3 }], clanId: 1, bundle: bundle(1), noticeKey: null }),
  fetchClanBilling: (clanId) => wait(`billing-${clanId}`),
});
stubModule("api/billingService.js", { manualUpgradeClan: () => wait("upgrade") });
stubModule("api/paymentService.js", {
  createSepayPayment: () => wait("create"), getPaymentStatus: (code) => wait(`status-${code}`), cancelPendingPayment: () => wait("cancel"),
});
const { default: useBillingData } = await import("../src/features/billing-payment/hooks/useBillingData.js");
const { default: useBillingPayments } = await import("../src/features/billing-payment/hooks/useBillingPayments.js");

const bundle = (clanId) => ({ plans: [], billing: { clan_id: clanId }, payments: [{ id: clanId * 10 }], error: null });
const plan = { id: 1, code: "BASIC", name: "Basic", price_vnd: 50000, billing_cycle: "monthly" };
const labels = { getPlanNameText: () => "Basic", getPlanPeriodUnit: () => "tháng" };
const status = { activePendingPayment: null, isPlanDowngrade: () => false };

async function openPage() {
  calls.length = 0;
  const view = mount(() => {
    const data = useBillingData(translate);
    return { data, pay: useBillingPayments(translate, async () => true, data, status, labels) };
  });
  await settle();
  return { view, choose: (clanId) => view.result.data.handleClanChange({ target: { value: String(clanId) } }) };
}

test("chọn họ 2 rồi họ 3: phản hồi của họ 2 về sau không thay gói và đơn của họ 3", async () => {
  const { view, choose } = await openPage();
  choose(2);
  choose(3);
  pending["billing-3"].resolve(bundle(3));
  await settle();
  assert.equal(view.result.data.billingLoading, false);
  pending["billing-2"].resolve(bundle(2));
  await settle();
  assert.equal(view.result.data.billing.clan_id, 3);
  assert.deepEqual(view.result.data.payments, [{ id: 30 }]);
});

test("họ 2 trả lời trước thì trang vẫn ở trạng thái đang tải họ 3", async () => {
  const { view, choose } = await openPage();
  choose(2);
  choose(3);
  pending["billing-2"].resolve(bundle(2));
  await settle();
  assert.equal(view.result.data.billingLoading, true);
  assert.notEqual(view.result.data.billing?.clan_id, 2);
});

test("kiểm tra đơn cũ về sau khi đã mở đơn mới: chỉ đơn cũ được coi là đã trả", async () => {
  const { view } = await openPage();
  view.result.data.setPaymentDialog({ orderCode: "DH1", status: "pending" });
  view.result.pay.checkCurrentPaymentStatus();
  view.result.data.setPaymentDialog({ orderCode: "DH2", status: "pending" });
  assert.equal(view.result.pay.paymentChecking, false, "đơn mới không bị khóa nút kiểm tra");
  pending["status-DH1"].resolve({ payment: { status: "paid" } });
  await settle();
  assert.equal(view.result.data.paymentDialog.status, "pending");
  assert.deepEqual(calls, ["status-DH1", "billing-1"], "đơn cũ đã trả thì vẫn tải lại gói");
});

test("tạo đơn cho họ 1, đổi sang họ 2 trước khi có mã QR: không hiện đơn của họ 1, không tải lại họ 1", async () => {
  const { view, choose } = await openPage();
  view.result.pay.handleCreateSepayPayment(plan);
  await settle();
  choose(2);
  pending.create.resolve({ order_code: "DH1", amount_vnd: 50000 });
  await settle();
  pending["billing-2"].resolve(bundle(2));
  await settle();
  assert.equal(view.result.data.paymentDialog, null);
  assert.equal(view.result.data.billing.clan_id, 2);
  assert.deepEqual(calls, ["create", "billing-2"]);
});

test("không đổi gì trong lúc chờ: tạo đơn, kiểm tra đơn vẫn như cũ", async () => {
  const { view } = await openPage();
  view.result.pay.handleCreateSepayPayment(plan);
  await settle();
  pending.create.resolve({ order_code: "DH1", amount_vnd: 50000 });
  await settle();
  pending["billing-1"].resolve(bundle(1));
  await settle();
  assert.equal(view.result.data.paymentDialog.orderCode, "DH1");
  view.result.pay.checkCurrentPaymentStatus();
  assert.equal(view.result.pay.paymentChecking, true);
  pending["status-DH1"].resolve({ payment: { status: "pending" } });
  await settle();
  assert.equal(view.result.pay.paymentChecking, false);
  assert.match(view.result.data.message, /payNotConfirmed/);
});
