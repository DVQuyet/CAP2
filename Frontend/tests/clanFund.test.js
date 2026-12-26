import test from "node:test";
import assert from "node:assert/strict";
import { approvalForTransaction, campaignCompletionRate, campaignProgressWidth, canReviewTransaction } from "../src/features/fund/model/clanFund.js";

test("Thẻ đợt thu chỉ giới hạn độ rộng thanh tiến độ, vẫn hiện tỷ lệ vượt mục tiêu", () => {
  const campaign = { collected_amount: 1000, target_amount: 500 };
  assert.equal(campaignCompletionRate(campaign), 200);
  assert.equal(campaignProgressWidth(campaign), "100%");
});

test("Thẻ đợt thu dùng 1 làm mẫu số khi mục tiêu bằng 0", () => {
  const campaign = { collected_amount: 500, target_amount: 0 };
  assert.equal(campaignCompletionRate(campaign), 50000);
  assert.equal(campaignProgressWidth(campaign), "100%");
});

test("Thanh tiến độ giữ tỷ lệ chưa đạt mục tiêu", () => {
  const campaign = { collected_amount: 300, target_amount: 1000 };
  assert.equal(campaignCompletionRate(campaign), 30);
  assert.equal(campaignProgressWidth(campaign), "30%");
});

test("Duyệt và từ chối đều lấy thông tin từ giao dịch và bắt đầu với ghi chú rỗng", () => {
  const tx = Object.freeze({ id: 9, person_name: "An", amount: "1000", evidence_media_id: 3, manager_note: "thiếu" });
  for (const status of ["approved", "rejected"]) {
    assert.deepEqual(approvalForTransaction(tx, status), {
      transaction_id: 9,
      status,
      manager_note: "",
      evidence_media_id: 3,
      person_name: "An",
      amount: "1000"
    });
  }
});

test("Chỉ khoản thu đang chờ mới có nút duyệt: id khoản chi có thể trùng id khoản thu khác", () => {
  assert.equal(canReviewTransaction({ id: 5, type: "income", status: "pending" }), true);
  assert.equal(canReviewTransaction({ id: 5, status: "pending" }), true);
  assert.equal(canReviewTransaction({ id: 5, type: "expense", status: "pending" }), false);
  assert.equal(canReviewTransaction({ id: 5, type: "income", status: "approved" }), false);
});
