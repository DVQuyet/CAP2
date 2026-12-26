import test from "node:test";
import assert from "node:assert/strict";
import {
  boundedRoute, resolveParentAnchor, resolveRouteAxis, routeNumber,
} from "../src/features/tree/model/scene/routes.js";

const parent = { x: 20, y: 10, width: 100, height: 60 };
const child = (x, y) => ({ ...parent, x, y });

test("ưu tiên giá trị 0 đã lưu, chỉ lùi về khóa cũ nếu khóa mới không dùng được", () => {
  assert.equal(routeNumber({ x: 0, old: 30 }, "x", "old"), 0);
  assert.equal(routeNumber({ x: "?", old: "30" }, "x", "old"), 30);
  assert.equal(routeNumber({}, "x", "old"), null);
  assert.equal(boundedRoute({}, "x", "old", 43, 20, 60), 45);
  assert.equal(boundedRoute({ x: 90 }, "x", "old", 43, 20, 60), 60);
  assert.equal(boundedRoute({ old: -5 }, "x", "old", 43, 20, 60), 20);
});

test("điểm neo chỉnh một trục giữ tọa độ mặc định của trục kia và nằm trên mép thẻ", () => {
  const fallback = { x: 60, y: 40 };
  assert.deepEqual(resolveParentAnchor({ parentAnchorY: 68 }, parent, fallback), { x: 60, y: 70 });
  assert.deepEqual(resolveParentAnchor({ parentAnchorX: -10 }, parent, fallback), { x: 20, y: 40 });
});

test("con ở hàng dưới luôn vào từ trên kể cả khi lệch xa, cùng hàng đi ngang", () => {
  assert.equal(resolveRouteAxis({}, parent, [child(800, 70)]), "horizontal");
  assert.equal(resolveRouteAxis({}, parent, [child(800, 10)]), "vertical");
});

test("xếp chồng dùng trục dọc, thiết lập thủ công ghi đè hướng tự động", () => {
  const stacked = [child(200, 100), child(200, 300)];
  assert.equal(resolveRouteAxis({}, parent, stacked), "vertical");
  assert.equal(resolveRouteAxis({ axis: "HORIZONTAL" }, parent, stacked), "horizontal");
  assert.equal(resolveRouteAxis({}, parent, [child(20, 100), child(200, 100)]), "horizontal");
});
