import test from "node:test";
import assert from "node:assert/strict";

import { isScaleAtBound, resolveDragThreshold, shouldSkipNodeDrag, TOUCH_DRAG_THRESHOLD_PX } from "../src/features/tree/model/touchDrag.js";

test("shouldSkipNodeDrag bỏ qua ngón thứ hai (chụm zoom) và nút chuột phụ", () => {
  assert.equal(shouldSkipNodeDrag(null), true);
  assert.equal(shouldSkipNodeDrag({ isPrimary: false, button: 0 }), true);
  assert.equal(shouldSkipNodeDrag({ isPrimary: true, button: 2 }), true);
  assert.equal(shouldSkipNodeDrag({ isPrimary: true, button: 0 }), false);
  assert.equal(shouldSkipNodeDrag({ pointerType: "touch", isPrimary: true }), false);
});

test("resolveDragThreshold tăng ngưỡng dịch trên màn cảm ứng để tránh kéo nhầm khi chạm", () => {
  assert.equal(resolveDragThreshold("touch", 0), TOUCH_DRAG_THRESHOLD_PX);
  assert.equal(resolveDragThreshold("touch", 4), TOUCH_DRAG_THRESHOLD_PX);
  assert.equal(resolveDragThreshold("touch", 16), 16);
  assert.equal(resolveDragThreshold("mouse", 0), 0);
  assert.equal(resolveDragThreshold("mouse", 4), 4);
});

test("isScaleAtBound nhận diện khi chạm mức thu nhỏ hoặc phóng to tối đa", () => {
  assert.deepEqual(isScaleAtBound(0.12, 0.12, 2.6), { atMin: true, atMax: false });
  assert.deepEqual(isScaleAtBound(2.6, 0.12, 2.6), { atMin: false, atMax: true });
  assert.deepEqual(isScaleAtBound(1.0, 0.12, 2.6), { atMin: false, atMax: false });
  assert.deepEqual(isScaleAtBound(NaN, 0.12, 2.6), { atMin: false, atMax: false });
});
