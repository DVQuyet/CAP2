import test from "node:test";
import assert from "node:assert/strict";
import {
  getEmptyPlanForm, getPlanCodeKey, getPlanPayload, getPlanPeriodQuantity, getPlanTotalAmount,
  getPurchaseQuantity, getUsagePercentages, hasPeriodPicker, isLifetimeCycle, paymentMatchesPlanPurchase, toPlanForm,
} from "../src/features/billing-payment/model/billingPlans.js";
import { normalizeRole } from "../src/features/billing-payment/model/billingRole.js";
import { getBillingStatus, isPaymentExpired } from "../src/features/billing-payment/model/billingStatus.js";
import { getExpiryText } from "../src/features/billing-payment/model/billingExpiry.js";
import {
  getNewPaymentDialog, getPaymentPayload, getSelectedPaymentDialog,
} from "../src/features/billing-payment/model/paymentDialog.js";

// Mẫu gói và đơn từ Backend/tests/validation.writeRoutes.test.js và payment.cancel.test.js.
const plan = {
  id: 2, code: "PRO", name: "Pro", description: "", price_vnd: 99000,
  billing_cycle: "monthly", person_limit: 100, account_limit: 0, is_active: false,
};
const t = (key) => key;

test("vai trò theo tên được ưu tiên trước mã vai trò", () => {
  assert.equal(normalizeRole("tộc trưởng", 1), "manager");
  assert.equal(normalizeRole("", 1), "admin");
  assert.equal(normalizeRole("thành viên"), "member");
});

test("số kỳ trên ô nhập và tổng tiền theo id gói", () => {
  assert.equal(getPurchaseQuantity(""), 1);
  assert.equal(getPurchaseQuantity(120 + 1), 120);
  assert.equal(getPlanPeriodQuantity(plan, {}), 1);
  assert.equal(getPlanTotalAmount(plan, { [plan.id]: "2" }), 2 * plan.price_vnd);
});

test("đơn chờ phải khớp cả mã gói, số kỳ và số tiền", () => {
  const payment = { plan_code: "pro", period_quantity: "2", amount_vnd: 2 * plan.price_vnd };
  assert.equal(paymentMatchesPlanPurchase(payment, plan, 2), true);
  assert.equal(paymentMatchesPlanPurchase({ ...payment, plan_code: "BASIC" }, plan, 2), false);
  assert.equal(paymentMatchesPlanPurchase({ ...payment, period_quantity: 1 }, plan, 2), false);
  assert.equal(paymentMatchesPlanPurchase({ ...payment, amount_vnd: plan.price_vnd }, plan, 2), false);
  assert.equal(paymentMatchesPlanPurchase(null, plan, 2), false);
});

test("chỉ payload của admin có clan_id", () => {
  const purchase = { plan_code: "PRO", period_quantity: 2 };
  assert.deepEqual(getPaymentPayload(false, 3, plan, 2), purchase);
  assert.deepEqual(getPaymentPayload(true, 3, plan, 2), { clan_id: 3, ...purchase });
});

test("mở đơn mới và mở lại đơn giữ dữ liệu QR, nội dung chuyển khoản và kỳ dự phòng", () => {
  const payment = {
    order_code: "DH501", amount_vnd: 100000, transfer_content: "CK DH501",
    qr_url: Symbol("qr_url"), plan_code: plan.code,
  };
  const unit = () => "billingPayment.period.month";
  const created = getNewPaymentDialog(payment, plan, 2, unit);
  const selected = getSelectedPaymentDialog(payment, t, unit);
  for (const dialog of [created, selected]) {
    assert.equal(dialog.qrUrl, payment.qr_url);
    assert.equal(dialog.orderCode, payment.order_code);
    assert.equal(dialog.amountVnd, payment.amount_vnd);
    assert.equal(dialog.transferContent, payment.transfer_content);
    assert.equal(dialog.status, "pending");
    assert.equal(dialog.periodUnit, unit());
  }
  assert.equal(created.periodQuantity, 2);
  assert.equal(selected.periodQuantity, 1);
  assert.equal(getSelectedPaymentDialog({ order_code: "DH501" }, t, unit).transferContent, "Thanh toan DH501");
});

test("chọn đơn pending đầu tiên và trả đúng khóa trạng thái", () => {
  const paid = { status: "paid" };
  const pending = { status: "pending" };
  const cancelled = { status: "cancelled" };
  const { activePendingPayment, getPaymentStatusText } = getBillingStatus(null, [paid, pending, { ...pending }]);
  assert.equal(activePendingPayment, pending);
  assert.equal(getPaymentStatusText(paid, t), "billingPayment.status.paid");
  assert.equal(getPaymentStatusText(pending, t), "billingPayment.status.pendingActive");
  assert.equal(getPaymentStatusText(cancelled, t), "billingPayment.status.cancelled");
});

test("đơn chờ quá 24 giờ là hết hạn: không còn chặn mua, có câu báo riêng", () => {
  const now = Date.parse("2026-12-26T10:00:00Z");
  const fresh = { status: "pending", created_at: "2026-12-25T10:30:00Z" };
  const stale = { status: "pending", created_at: "2026-12-25T09:30:00Z" };
  assert.equal(isPaymentExpired(fresh, now), false);
  assert.equal(isPaymentExpired(stale, now), true);
  assert.equal(isPaymentExpired({ status: "pending" }, now), false);
  assert.equal(isPaymentExpired({ status: "cancelled" }, now), true);
  assert.equal(isPaymentExpired({ ...stale, status: "paid" }, now), false);
  const status = getBillingStatus(null, [stale, fresh], now);
  assert.equal(status.activePendingPayment, fresh);
  assert.equal(status.getPaymentStatusText(stale, t), "billingPayment.status.pendingExpired");
});

test("gói trọn đời: còn hiệu lực khi hạn NULL, mua một lần, không hỏi số kỳ", () => {
  const lifetime = { ...plan, billing_cycle: "lifetime" };
  assert.equal(isLifetimeCycle(lifetime), true);
  assert.equal(isLifetimeCycle({ period_unit: "lifetime", billing_cycle: null }), true);
  assert.equal(isLifetimeCycle(plan), false);
  assert.equal(hasPeriodPicker(lifetime), false);
  assert.equal(hasPeriodPicker({ billing_cycle: "free" }), false);
  assert.equal(hasPeriodPicker(plan), true);
  assert.equal(getPlanTotalAmount(lifetime, { [plan.id]: 5 }), plan.price_vnd);
  const current = { status: "active", plan_code: "PRO", expires_at: null };
  assert.equal(getBillingStatus(current, []).isPlanDowngrade("BASIC"), true);
  assert.equal(getBillingStatus({ ...current, expires_at: "2020-01-01" }, []).isPlanDowngrade("BASIC"), false);
});

test("hạn của giao dịch: ngày cụ thể, không thời hạn cho gói trọn đời, đơn chưa trả thì chưa có hạn", () => {
  assert.equal(getExpiryText({ status: "paid", period_expires_at: "2027-01-05T00:00:00Z" }, t), "05/01/2027");
  assert.equal(getExpiryText({ status: "paid", billing_cycle: "lifetime" }, t), "billingPayment.currentPlan.unlimited");
  assert.equal(getExpiryText({ status: "pending", billing_cycle: "lifetime" }, t), "billingPayment.currentPlan.unlimited");
  assert.equal(getExpiryText({ status: "pending", billing_cycle: "monthly" }, t), "billingPayment.history.unpaid");
  assert.equal(getExpiryText({ status: "paid", billing_cycle: "monthly" }, t), "billingPayment.history.unknown");
  assert.equal(getSelectedPaymentDialog({ billing_cycle: "yearly" }, t, () => "").plan.billing_cycle, "yearly");
});

test("biểu mẫu gói, mã danh mục và giới hạn sử dụng", () => {
  const { id: _id, ...fields } = plan;
  assert.deepEqual(toPlanForm(null), getEmptyPlanForm());
  assert.deepEqual(getPlanPayload(toPlanForm({ ...plan, is_active: 0 })), fields);
  assert.equal(getPlanCodeKey("Family Plus"), "plus");
  assert.deepEqual(getUsagePercentages({ ...plan, current_people: 120 }), {
    usagePeoplePercent: 100, usageAccountsPercent: 0,
  });
});
