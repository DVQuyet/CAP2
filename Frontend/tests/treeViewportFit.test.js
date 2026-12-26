import test from "node:test";
import assert from "node:assert/strict";
import { fitTreeViewport } from "../src/features/tree/model/viewportFit.js";
import { MOBILE_TREE_NAME } from "../src/features/tree/model/config.js";
import { buildSample } from "./fixtures/treeSamples.js";
import { treeSceneApi } from "./fixtures/treeSceneApi.js";

const phone = { width: 358, height: 680 };
const card = (x, y, width = 240) => ({ x, y, width, height: 100 });

test("cây nhỏ ở 390px vừa cả hai mép với mức zoom đọc được", () => {
  const nodes = [card(100, 120), card(460, 400)];
  const { x, scale } = fitTreeViewport(nodes, phone, { mobile: true, fontSize: 17 });
  assert.equal(scale, 326 / 600);
  assert.ok(Math.abs(x + nodes[0].x * scale - 16) < 0.001);
  assert.ok(Math.abs(x + (nodes[1].x + nodes[1].width) * scale - (phone.width - 16)) < 0.001);
});

test("cây quá rộng vẫn mở ngay tại thẻ gốc thay vì khoảng trống giữa các nhánh", () => {
  const root = { ...card(900, 120, 480), personIds: [1, 2] };
  const { x, scale } = fitTreeViewport([root, card(2400, 120), card(4500, 400)], phone, { mobile: true, fontSize: 17 });
  assert.equal(x + (root.x + root.width / 2) * scale, phone.width / 2);
  assert.ok(Math.abs(scale * 17 * 1.4 - 11) < 0.001);
  assert.ok(root.width * scale < phone.width);
});

test("khung máy tính vẫn giữ khoảng lề và phần dành cho nhãn đời", () => {
  const viewport = { width: 1280, height: 800 };
  const { x, y, scale } = fitTreeViewport([card(120, 100, 1080)], viewport, { mobile: false, laneGutter: 120 });
  assert.equal(x, 92);
  assert.equal(scale, (1280 - 184) / 1200);
  assert.equal(y + 150 * scale, 400);
});

test("máy tính: cây rộng quá mức thu nhỏ nhất thì căn vào thẻ có thật, không mở ra khoảng trống giữa hai nhánh", () => {
  const viewport = { width: 1000, height: 600 };
  const root = { ...card(80000, 100, 480), personIds: [1, 2] };
  const mine = card(20000, 700);
  const nodes = [root, card(0, 400), mine, card(129000, 400)];
  const opened = fitTreeViewport(nodes, viewport, { mobile: false });
  assert.equal(opened.scale, 0.2);
  assert.ok(Math.abs(opened.x + 80240 * 0.2 - 500) < 0.001);
  const self = fitTreeViewport(nodes, viewport, { mobile: false, focusNode: mine });
  assert.ok(Math.abs(self.x + 20120 * 0.2 - 500) < 0.001);
});

test("Vừa màn hình thu đủ 120 người ở cả hai cỡ, không hạ mức zoom khi mở cây", () => {
  const sample = buildSample("random120");
  const { people, references } = treeSceneApi.layout(sample.people, sample.families, sample.childRows);
  const { nodes } = treeSceneApi.buildDisplayTree(people, sample.families, sample.childRows, { referencePlacements: references });
  for (const viewport of [phone, { width: 1280, height: 800 }]) {
    const mobile = viewport === phone;
    const options = { mobile, fontSize: 17, laneGutter: mobile ? 0 : 120 };
    const initial = fitTreeViewport(nodes, viewport, options);
    const { x, y, scale } = fitTreeViewport(nodes, viewport, { ...options, fitAll: true });
    assert.equal(initial.scale, mobile ? MOBILE_TREE_NAME.minPx / (17 * MOBILE_TREE_NAME.maxBoost) : 0.2);
    assert.ok(scale > 0 && scale < (mobile ? 0.08 : 0.18));
    const side = mobile ? 16 : 92;
    for (const node of nodes) {
      assert.ok(x + (node.x - options.laneGutter) * scale >= side - 0.001);
      assert.ok(x + (node.x + node.width) * scale <= viewport.width - side + 0.001);
      assert.ok(y + node.y * scale >= (mobile ? MOBILE_TREE_NAME.titleClearance : 92) - 0.001);
      assert.ok(y + (node.y + node.height) * scale <= viewport.height - (mobile ? MOBILE_TREE_NAME.dockClearance : 92) + 0.001);
    }
  }
});

test("Vừa màn hình cũng thu theo chiều cao khi cây hẹp nhưng có nhiều đời", () => {
  const nodes = [card(0, 0), card(0, 7900)];
  const { scale, y } = fitTreeViewport(nodes, phone, { mobile: true, fitAll: true });
  assert.equal(scale, (phone.height - MOBILE_TREE_NAME.titleClearance - MOBILE_TREE_NAME.dockClearance) / 8000);
  assert.equal(y, MOBILE_TREE_NAME.titleClearance);
});
