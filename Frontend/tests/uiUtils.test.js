import test from "node:test";
import assert from "node:assert/strict";
import {
  badgeClass, buttonClass, chipClass, cx, describedBy, fieldIds, isBlocked, isTopOfStack, nextTabIndex,
  popStack, pushStack, tabIds, toastDuration, toastRole, DEFAULT_TOAST_MS,
} from "../src/shared/components/ui/uiUtils.js";
import { MAX_TOASTS, splitByRole, toastReducer } from "../src/shared/components/ui/toastState.js";

test("cx bỏ giá trị rỗng", () => {
  assert.equal(cx("a", false, null, undefined, "", "b"), "a b");
});

test("buttonClass: biến thể, cỡ, icon, danger đặc", () => {
  assert.equal(buttonClass({ variant: "primary" }), "ui-btn ui-btn--primary");
  assert.equal(buttonClass({ variant: "gold", size: "sm" }), "ui-btn ui-btn--gold ui-btn--sm");
  assert.equal(buttonClass({ variant: "ghost", size: "lg", icon: true, className: "x" }), "ui-btn ui-btn--ghost ui-btn--lg ui-btn--icon x");
  assert.equal(buttonClass({ variant: "kỳ lạ", size: "xl" }), "ui-btn ui-btn--secondary");
  assert.equal(buttonClass({ variant: "danger", solid: true }), "ui-btn ui-btn--danger ui-btn--danger-solid");
  assert.equal(buttonClass({ variant: "primary", solid: true }), "ui-btn ui-btn--primary");
  assert.equal(buttonClass(), "ui-btn ui-btn--secondary");
});

test("chipClass và badgeClass", () => {
  assert.equal(chipClass(), "ui-chip");
  assert.equal(chipClass({ block: true }), "ui-chip ui-chip--block");
  assert.equal(badgeClass(), "ui-badge ui-badge--neutral");
  assert.equal(badgeClass({ tone: "success" }), "ui-badge ui-badge--success");
  assert.equal(badgeClass({ tone: "nope" }), "ui-badge ui-badge--neutral");
});

test("isBlocked: vô hiệu hoặc đang chạy đều chặn", () => {
  assert.equal(isBlocked({}), false);
  assert.equal(isBlocked({ disabled: true }), true);
  assert.equal(isBlocked({ busy: true }), true);
});

test("fieldIds và describedBy nối đúng id gợi ý, lỗi", () => {
  const ids = fieldIds("f1");
  assert.deepEqual(ids, { control: "f1", hint: "f1-hint", error: "f1-error" });
  assert.equal(describedBy({ ids, hasHint: false, hasError: false }), undefined);
  assert.equal(describedBy({ ids, hasHint: true, hasError: false }), "f1-hint");
  assert.equal(describedBy({ ids, hasHint: true, hasError: true }), "f1-hint f1-error");
  assert.equal(describedBy({ ids, hasHint: false, hasError: true, extra: "ext" }), "ext f1-error");
});

test("nextTabIndex: vòng, Home/End, bỏ tab vô hiệu", () => {
  const items = [{ id: "a" }, { id: "b", disabled: true }, { id: "c" }, { id: "d" }];
  assert.equal(nextTabIndex(items, 0, "ArrowRight"), 2);
  assert.equal(nextTabIndex(items, 3, "ArrowRight"), 0);
  assert.equal(nextTabIndex(items, 0, "ArrowLeft"), 3);
  assert.equal(nextTabIndex(items, 2, "ArrowLeft"), 0);
  assert.equal(nextTabIndex(items, 2, "Home"), 0);
  assert.equal(nextTabIndex(items, 0, "End"), 3);
  assert.equal(nextTabIndex(items, 2, "Enter"), 2);
  assert.equal(nextTabIndex([{ id: "x", disabled: true }], 0, "Home"), -1);
  assert.equal(nextTabIndex([], 0, "ArrowRight"), -1);
});

test("tabIds ghép id tab và panel khớp nhau", () => {
  assert.deepEqual(tabIds("t", "info"), { tab: "t-tab-info", panel: "t-panel-info" });
});

test("toast: role và thời gian tự đóng", () => {
  assert.equal(toastRole("error"), "alert");
  assert.equal(toastRole("success"), "status");
  assert.equal(toastDuration({ tone: "success" }), DEFAULT_TOAST_MS);
  assert.equal(toastDuration({ tone: "info", duration: 1500 }), 1500);
  assert.equal(toastDuration({ tone: "error" }), 0);
  assert.equal(toastDuration({ tone: "info", action: { label: "Thử lại" } }), 0);
  assert.equal(toastDuration({ tone: "info", busy: true }), 0);
  assert.equal(toastDuration({ tone: "info", duration: 0 }), 0);
  assert.equal(toastDuration({ tone: "info", duration: -5 }), DEFAULT_TOAST_MS);
});

test("toastReducer: thêm, cập nhật, đóng, giới hạn số lượng", () => {
  let state = [];
  state = toastReducer(state, { type: "add", toast: { id: "1", tone: "info", message: "a" } });
  state = toastReducer(state, { type: "update", id: "1", patch: { tone: "success", message: "b" } });
  assert.deepEqual(state, [{ id: "1", tone: "success", message: "b" }]);
  state = toastReducer(state, { type: "add", toast: { id: "1", tone: "error", message: "c" } });
  assert.equal(state.length, 1);
  assert.equal(state[0].message, "c");
  for (let i = 2; i < 2 + MAX_TOASTS + 2; i += 1) state = toastReducer(state, { type: "add", toast: { id: String(i), tone: "info", message: "x" } });
  assert.equal(state.length, MAX_TOASTS);
  assert.equal(state[state.length - 1].id, String(MAX_TOASTS + 3));
  state = toastReducer(state, { type: "dismiss", id: state[0].id });
  assert.equal(state.length, MAX_TOASTS - 1);
  assert.deepEqual(toastReducer(state, { type: "clear" }), []);
  assert.equal(toastReducer(state, { type: "lạ" }), state);
});

test("splitByRole tách lỗi khỏi thông báo thường", () => {
  const { alerts, statuses } = splitByRole([{ id: 1, tone: "error" }, { id: 2, tone: "success" }, { id: 3, tone: "info" }]);
  assert.deepEqual(alerts.map((item) => item.id), [1]);
  assert.deepEqual(statuses.map((item) => item.id), [2, 3]);
});

test("ngăn xếp modal: chỉ cái trên cùng được coi là top", () => {
  let stack = [];
  stack = pushStack(stack, "a");
  stack = pushStack(stack, "b");
  stack = pushStack(stack, "b");
  assert.deepEqual(stack, ["a", "b"]);
  assert.equal(isTopOfStack(stack, "b"), true);
  assert.equal(isTopOfStack(stack, "a"), false);
  stack = popStack(stack, "b");
  assert.equal(isTopOfStack(stack, "a"), true);
  assert.equal(isTopOfStack([], "a"), false);
});
