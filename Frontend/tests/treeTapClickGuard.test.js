import test from "node:test";
import assert from "node:assert/strict";
import { guardTapClick, TAP_CLICK_WAIT_MS } from "../src/features/tree/model/tapClickGuard.js";

function setup(pointerType = "touch") {
  const target = new EventTarget();
  const timers = [];
  const release = guardTapClick(target, { pointerType }, (run, ms) => timers.push({ run, ms }));
  const reached = [];
  target.addEventListener("click", (event) => { if (!event.defaultPrevented) reached.push(event); });
  const fire = (type) => target.dispatchEvent(new Event(type, { cancelable: true }));
  return { release, timers, reached, fire };
}

test("cú click của chính lần chạm bị nuốt, click sau vẫn tới nút", () => {
  const { fire, reached } = setup();
  fire("pointerup");
  fire("click");
  assert.equal(reached.length, 0);
  fire("click");
  assert.equal(reached.length, 1);
});

test("chạm lần sau không bị nuốt dù lần trước không sinh click", () => {
  const { fire, reached } = setup();
  fire("pointerup");
  fire("pointerdown");
  fire("click");
  assert.equal(reached.length, 1);
});

test("hết thời gian chờ hoặc cú chạm bị hủy thì tự gỡ", () => {
  const late = setup();
  late.fire("pointerup");
  assert.equal(late.timers[0].ms, TAP_CLICK_WAIT_MS);
  late.timers[0].run();
  late.fire("click");
  assert.equal(late.reached.length, 1);

  const cancelled = setup();
  cancelled.fire("pointercancel");
  cancelled.fire("click");
  assert.equal(cancelled.reached.length, 1);
});

test("chuột không cần chặn", () => {
  const { release, fire, reached } = setup("mouse");
  assert.equal(release, null);
  fire("click");
  assert.equal(reached.length, 1);
});
