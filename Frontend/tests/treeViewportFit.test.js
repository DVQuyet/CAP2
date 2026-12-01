import test from "node:test";
import assert from "node:assert/strict";
import { fitTreeViewport } from "../src/features/tree/model/viewportFit.js";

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
