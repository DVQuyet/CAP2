import test from "node:test";
import assert from "node:assert/strict";
import { resolveNodeDragAction } from "../src/features/tree/model/nodeDragEnd.js";

const tap = { moved: false, deltaX: 0, deltaY: 0 };
const drag = { moved: true, deltaX: 0, deltaY: 12 };

test("Chụm zoom hoặc pointercancel không chọn người, gọi onClick hay dời thẻ", () => {
  for (const kind of ["person", "display"]) {
    assert.equal(resolveNodeDragAction({ ...tap, cancelled: true }, kind), "cancel");
    assert.equal(resolveNodeDragAction({ ...drag, cancelled: true }, kind), "cancel");
  }
});

test("Thả bình thường giữ cách phân biệt bấm và kéo của từng loại thẻ", () => {
  for (const kind of ["person", "display"]) {
    assert.equal(resolveNodeDragAction(tap, kind), "click");
    assert.equal(resolveNodeDragAction(drag, kind), "move");
  }
  const snappedBack = { ...tap, moved: true };
  assert.equal(resolveNodeDragAction(snappedBack, "person"), "click");
  assert.equal(resolveNodeDragAction(snappedBack, "display"), "move");
});
