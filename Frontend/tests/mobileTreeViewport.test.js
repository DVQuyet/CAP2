import test from "node:test";
import assert from "node:assert/strict";
import { fitTreeViewport } from "../src/features/tree/model/viewportFit.js";
import { MOBILE_TREE_NAME } from "../src/features/tree/model/config.js";

test("khung mở ở 390px cho thẻ sát mép trái đủ lề và đặt thẻ trọng tâm xa dải nút", () => {
  const viewer = { x: 1360, y: 600, width: 480, height: 100 };
  const neighbor = { x: 1205, y: 820, width: 240, height: 100 };
  const nodes = [viewer, neighbor, { x: 2500, y: 600, width: 240, height: 100 }];
  const viewport = { width: 358, height: 812 };
  const { x, y, scale } = fitTreeViewport(nodes, viewport, { mobile: true, fontSize: 17, focusNode: viewer });
  assert.ok(Math.abs(x + neighbor.x * scale - 16) < 0.001);
  assert.ok(x + (viewer.x + viewer.width) * scale <= viewport.width - 16);
  assert.ok(y + viewer.y * scale >= MOBILE_TREE_NAME.titleClearance);
  assert.ok(y + (viewer.y + viewer.height) * scale < viewport.height / 2);
});
