import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitPathViewport, PATH_MIN_SCALE, stepPathIndex } from "../src/features/tree/model/pathView.js";

const node = (x, y) => ({ x, y, width: 220, height: 96 });
const desktop = { x: 0, y: 0, width: 1280, height: 720 };
const onScreen = (view, card) => ({
  left: view.x + card.x * view.scale, top: view.y + card.y * view.scale,
  right: view.x + (card.x + card.width) * view.scale, bottom: view.y + (card.y + card.height) * view.scale,
});

test("đường quan hệ vừa khung: mọi thẻ nằm trọn trong vùng còn trống", () => {
  const area = { x: 0, y: 0, width: 880, height: 720 }; // khung trợ lý che bên phải
  const path = [node(0, 0), node(1500, 400), node(2400, 900)];
  const view = fitPathViewport(path, area);
  assert.equal(view.fits, true);
  for (const card of path) {
    const box = onScreen(view, card);
    assert.ok(box.left >= 0 && box.right <= area.width && box.top >= 0 && box.bottom <= area.height);
  }
});

test("đường quá dài: không thu dưới mức đọc được, canh vào người đầu đường", () => {
  const path = [node(0, 0), node(20000, 800)];
  const view = fitPathViewport(path, desktop);
  assert.equal(view.fits, false);
  assert.equal(view.scale, PATH_MIN_SCALE.desktop);
  const first = onScreen(view, path[0]);
  assert.ok(Math.abs((first.left + first.right) / 2 - desktop.width / 2) < 0.01);
  assert.ok(first.top >= 0 && first.bottom <= desktop.height);

  const phone = fitPathViewport(path.map((card, index) => ({ ...card, x: index * 1200 })), { x: 0, y: 0, width: 390, height: 700 }, { mobile: true });
  assert.equal(phone.fits, false);
  assert.equal(phone.scale, PATH_MIN_SCALE.mobile);
});

test("hai người sát nhau không phóng quá to; khung chưa có kích thước thì bỏ qua", () => {
  assert.equal(fitPathViewport([node(0, 0), node(240, 0)], { x: 0, y: 0, width: 4000, height: 3000 }).scale, 1.4);
  assert.equal(fitPathViewport([], desktop), null);
  assert.equal(fitPathViewport([node(0, 0)], { x: 0, y: 0, width: 0, height: 0 }), null);
});

test("đi từng người dừng ở hai đầu đường", () => {
  assert.equal(stepPathIndex(0, -1, 4), 0);
  assert.equal(stepPathIndex(0, 1, 4), 1);
  assert.equal(stepPathIndex(3, 1, 4), 3);
  assert.equal(stepPathIndex(0, 1, 0), 0);
});

test("khung trợ lý khai báo che cây bằng data-tree-cover, cây không dò theo tên lớp", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.match(read("../src/features/ai-chat/components/ChatWindow.jsx"), /className="ai-chat-window" data-tree-cover/);
  assert.doesNotMatch(read("../src/features/tree/hooks/treeVisibleArea.js"), /ai-chat-window/);
});
