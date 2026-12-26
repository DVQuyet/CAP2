import test from "node:test";
import assert from "node:assert/strict";
import { reconciliationMessageKey } from "../src/features/billing-payment/model/reconciliation.js";
import vi from "../src/i18n/locales/feedback/vi.json" with { type: "json" };
import en from "../src/i18n/locales/feedback/en.json" with { type: "json" };

test("chuyển khoản có nhiều mã đơn và lỗi cổng thanh toán dùng hai câu riêng", () => {
  assert.equal(reconciliationMessageKey("ambiguous_transfer"), "feedback.ambiguousTransfer");
  assert.equal(reconciliationMessageKey("api_error"), "billingPayment.messages.reconcileError");
  assert.ok(vi.ambiguousTransfer && en.ambiguousTransfer);
  assert.deepEqual(Object.keys(vi).sort(), Object.keys(en).sort());
});

test("giữ câu báo thiếu mã truy cập và câu mặc định khi chưa xác nhận", () => {
  assert.equal(reconciliationMessageKey("missing_api_token"), "billingPayment.messages.missingApiToken");
  assert.equal(reconciliationMessageKey(null), "billingPayment.messages.payNotConfirmed");
  assert.equal(reconciliationMessageKey(undefined), "billingPayment.messages.payNotConfirmed");
});
