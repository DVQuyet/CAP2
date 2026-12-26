import test from "node:test";
import assert from "node:assert/strict";
import { trackPointer, restorePreview, restoreLinePreview } from "../src/features/tree/utils/tree-editor/pointerDrag.js";
import { dragPreview } from "../src/features/tree/utils/tree-editor/dragPreview.js";

function dragSession() {
  const events = [];
  const listeners = new Map();
  const target = {
    addEventListener(type, fn, options) {
      listeners.set(type, { fn, capture: options === true });
    },
    removeEventListener(type, fn, options) {
      const listener = listeners.get(type);
      if (listener?.fn === fn && listener.capture === (options === true)) listeners.delete(type);
    },
  };
  const drag = trackPointer(target, 5, {
    move: (event) => events.push(event.type),
    up: () => events.push("up"),
    cancel: () => events.push("cancel"),
    cleanup: (committed) => events.push(["cleanup", committed]),
  });
  const fire = (type, pointerId = 5) => listeners.get(type)?.fn({ type, pointerId });
  return { events, listeners, fire, drag };
}

test("Chỉ con trỏ bắt đầu kéo mới được di chuyển và thả", () => {
  const { events, listeners, fire, drag } = dragSession();
  for (const type of ["pointermove", "pointerup", "pointercancel"]) fire(type, 6);
  fire("pointermove");
  fire("pointerup");
  drag.finish({ type: "pointerup", pointerId: 5 });
  drag.abort();
  assert.deepEqual(events, ["pointermove", ["cleanup", true], "up"]);
  assert.equal(listeners.size, 0);
});

for (const type of ["pointercancel", "blur", "pointerdown"]) {
  test(`Hủy kéo khi ${type}, không ghi thay đổi khi thả sau đó`, () => {
    const { events, listeners, fire } = dragSession();
    assert.equal(listeners.get("pointerdown").capture, true);
    fire("pointerdown");
    assert.deepEqual(events, []);
    fire(type, type === "pointerdown" ? 6 : 5);
    fire("pointerup");
    assert.deepEqual(events, [["cleanup", false], "cancel"]);
    assert.equal(listeners.size, 0);
  });
}

test("Gỡ cây giữa lúc kéo chỉ dọn tài nguyên, không gọi callback cập nhật state", () => {
  const { events, listeners, drag } = dragSession();
  drag.dispose();
  drag.dispose();
  drag.finish({ type: "pointercancel", pointerId: 5 });
  assert.deepEqual(events, [["cleanup", false]]);
  assert.equal(listeners.size, 0);
});

test("Hủy kéo loại bỏ cả frame có mã 0 đang chờ", () => {
  const frames = new Map();
  const preview = dragPreview(() => assert.fail("Không được vẽ sau khi hủy"), {
    requestAnimationFrame(callback) { frames.set(0, callback); return 0; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  const drag = trackPointer(new EventTarget(), 1, { cleanup: preview.cancel });
  preview.schedule(1);
  drag.abort();
  assert.equal(frames.size, 0);
});

test("Hoàn tác tiêu đề, kích thước và đường nối, giữ cập nhật mới của máy chủ", () => {
  const original = { x: 10, y: 20, fontSize: 30 };
  const current = { x: 35, y: 90, fontSize: 44 };
  assert.deepEqual(restorePreview(current, original, { x: 35, y: 40 }), { x: 10, y: 90, fontSize: 44 });
  assert.equal(current.x, 35);
  const size = { width: 120, height: 80 };
  assert.deepEqual(restorePreview({ 7: size }, {}, { 7: size }), {});
  assert.deepEqual(restoreLinePreview({ 2: { x: 24 } }, {}, 2, { x: 24 }), {});
  const routes = { 2: { x: 24, y: 32 }, 3: { baseY: 8 } };
  assert.deepEqual(restoreLinePreview(routes, { 2: { x: 8 } }, 2, { x: 24, y: 16 }),
    { 2: { x: 8, y: 32 }, 3: { baseY: 8 } });
});
