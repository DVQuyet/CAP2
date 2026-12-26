import test from "node:test";
import assert from "node:assert/strict";
import { mount } from "./helpers.reactHarness.js";
import useRequestScope from "../src/shared/hooks/useRequestScope.js";

function start(t, key) {
  const view = mount(() => useRequestScope(key));
  t.after(() => view.unmount());
  return {
    initial: view.result,
    change(value) {
      key = value;
      view.rerender();
      return view.result;
    },
  };
}

test("render lại cùng mã giữ hiệu lực yêu cầu cũ", t => {
  const { initial, change } = start(t, 3);
  const current = change(3);
  assert.equal(initial.scope, current.scope);
  assert.equal(initial.isCurrent(current.scope), true);
});

test("đổi họ rồi quay về mã cũ vẫn loại phản hồi của cả hai lần trước", t => {
  const { initial, change } = start(t, "3");
  const other = change("7");
  const current = change("3");
  assert.equal(initial.isCurrent(initial.scope), false);
  assert.equal(other.isCurrent(other.scope), false);
  assert.equal(current.isCurrent(current.scope), true);
});

test("bỏ chọn sự kiện không làm sống lại yêu cầu khi chưa chọn ban đầu", t => {
  const { initial, change } = start(t, null);
  const selected = change(12);
  const empty = change(null);
  assert.equal(empty.isCurrent(initial.scope), false);
  assert.equal(empty.isCurrent(selected.scope), false);
  assert.equal(empty.isCurrent(empty.scope), true);
});

test("gỡ trang vô hiệu hóa cả hàm kiểm tra đã giữ trước đó", () => {
  const view = mount(() => useRequestScope("họ"));
  const { isCurrent, scope } = view.result;
  view.unmount();
  assert.equal(isCurrent(scope), false);
});
