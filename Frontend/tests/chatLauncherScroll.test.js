import test from "node:test";
import assert from "node:assert/strict";
import { nextLauncherScroll } from "../src/features/ai-chat/model/launcherScroll.js";

const run = (positions) => positions.reduce(nextLauncherScroll, { away: false, last: 0 });

test("cuộn xuống ẩn nút trợ lý, cuộn lên hoặc về đầu trang hiện lại", () => {
  assert.equal(run([120]).away, true);
  assert.equal(run([120, 400, 380]).away, false);
  assert.equal(run([400, 20]).away, false);
});

test("rung tay vài px không đổi trạng thái, cuộn chậm vẫn cộng dồn đủ khoảng", () => {
  const hidden = run([200]);
  assert.equal(nextLauncherScroll(hidden, 195), hidden);
  assert.equal(run([60, 64, 68, 72, 76]).away, true);
  assert.equal(run([200, 196, 192, 188]).away, false);
});
