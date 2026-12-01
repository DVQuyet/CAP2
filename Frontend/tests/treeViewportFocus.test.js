import test from "node:test";
import assert from "node:assert/strict";
import { fitTreeViewport } from "../src/features/tree/model/viewportFit.js";

test("cây rộng ưu tiên thẻ người xem và nút vừa khít vẫn thu về toàn cây", () => {
  const founder = { x: 0, y: 0, width: 480, height: 100 };
  const viewer = { x: 1360, y: 600, width: 480, height: 100 };
  const viewport = { width: 358, height: 812 };
  const nodes = [founder, viewer];
  const { x, scale } = fitTreeViewport(nodes, viewport, { mobile: true, fontSize: 12, focusNode: viewer });
  assert.ok(Math.abs(x + (viewer.x + viewer.width / 2) * scale - viewport.width / 2) < 0.001);
  assert.ok(viewer.width * scale <= viewport.width - 32);
  assert.ok(Math.abs(scale * 12 * 1.4 - 11) < 0.001);
  const fitAll = fitTreeViewport(nodes, viewport, { mobile: true });
  assert.equal(fitAll.scale, 326 / 1840);
});
