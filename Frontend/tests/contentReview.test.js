import assert from "node:assert/strict";
import test from "node:test";
import { applySavedEdit, isAwaitingReview } from "../src/shared/utils/contentReview.js";

test("sửa mục đã duyệt hoặc bị từ chối: nhãn chuyển sang chờ duyệt, bỏ lý do từ chối cũ", () => {
  const saved = applySavedEdit({ id: 1, title: "cũ", status: "rejected", rejection_reason: "mờ" }, { title: "mới" }, { status: "pending" });
  assert.deepEqual(saved, { id: 1, title: "mới", status: "pending", rejection_reason: null });
  assert.equal(isAwaitingReview({ status: "pending" }), true);
});

test("quản lý sửa hoặc máy chủ không trả status: giữ trạng thái", () => {
  assert.equal(applySavedEdit({ status: "approved" }, {}, { status: "approved" }).status, "approved");
  assert.equal(applySavedEdit({ status: "approved" }, {}, {}).status, "approved");
  assert.equal(isAwaitingReview(undefined), false);
});
