import test from "node:test";
import assert from "node:assert/strict";
import { buttonLikeProps, rowLikeProps } from "../src/shared/utils/a11yClick.js";

function keypress(props, key, nested = false) {
  const calls = [];
  const currentTarget = { click: () => calls.push("click") };
  props.onKeyDown({
    key, currentTarget, target: nested ? {} : currentTarget,
    preventDefault: () => calls.push("prevent"),
  });
  return calls;
}

test("Enter trên nút giả có thể Tab tới kích hoạt đúng một lần", () => {
  assert.equal(buttonLikeProps.role, "button");
  assert.equal(buttonLikeProps.tabIndex, 0);
  assert.deepEqual(keypress(buttonLikeProps, "Enter"), ["prevent", "click"]);
});

test("Space trên dòng ngăn cuộn và giữ vai trò bảng", () => {
  assert.equal(rowLikeProps.role, undefined);
  assert.equal(rowLikeProps.tabIndex, 0);
  assert.deepEqual(keypress(rowLikeProps, " "), ["prevent", "click"]);
});

test("phím nổi bọt từ ô con không kích hoạt phần tử cha", () => {
  for (const props of [rowLikeProps, buttonLikeProps]) {
    for (const key of ["Enter", " "]) assert.deepEqual(keypress(props, key, true), []);
  }
});

test("không chặn điều hướng bàn phím hoặc thao tác thoát", () => {
  for (const key of ["Tab", "Escape", "ArrowDown"]) assert.deepEqual(keypress(rowLikeProps, key), []);
});
