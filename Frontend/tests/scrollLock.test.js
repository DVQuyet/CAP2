import assert from "node:assert/strict";
import test from "node:test";
import { lockPageScroll } from "../src/shared/utils/scrollLock.js";

test("hai hộp thoại đóng theo thứ tự bất kỳ thì trang cuộn lại được, giữ kiểu cũ", () => {
  const body = { style: { overflow: "auto" } };
  const closeFirst = lockPageScroll(body);
  const closeSecond = lockPageScroll(body);
  closeFirst();
  assert.equal(body.style.overflow, "hidden");
  closeFirst(); // gọi lặp không trừ hai lần
  assert.equal(body.style.overflow, "hidden");
  closeSecond();
  assert.equal(body.style.overflow, "auto");
});
