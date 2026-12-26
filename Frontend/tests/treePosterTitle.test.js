import test from "node:test";
import assert from "node:assert/strict";
import { placeTitle, posterGeometry } from "../src/features/tree/model/export/posterPlan.js";
import { PX_PER_MM } from "../src/features/tree/model/export/paper.js";

const bounds = { x: -100, y: 50, width: 1000, height: 600 };
const header = { width: 100, height: 40 };
const options = { bounds, header, maxWidth: 420, boxes: [] };

test("vùng in dừng đúng trước dải số tờ, giữ mép ghép khi xoay giấy", () => {
  for (const orientation of ["wide", "tall"]) {
    const { page, area, label, overlap } = posterGeometry("a4", orientation);
    assert.equal(overlap, 12 * PX_PER_MM);
    assert.equal(area.width, label.width);
    assert.ok(Math.abs(area.y + area.height - label.y) < 0.001);
    assert.ok(Math.abs(label.y + label.height + area.y - page.height) < 0.001);
  }
});

test("còn chỗ trống thì đặt tiêu đề lớn nhất ở giữa mà không đổi khung", () => {
  const title = placeTitle(options);
  assert.deepEqual([title.x, title.width, title.height, title.scale], [400, 400, 160, 4]);
  assert.deepEqual(title.bounds, bounds);
  assert.equal(placeTitle({ ...options, header: null }), null);
});

test("đụng thẻ ở giữa thì dịch ngang trước khi thu nhỏ chữ", () => {
  const box = { x: 390, y: 50, width: 20, height: 100 };
  const title = placeTitle({ ...options, boxes: [box] });
  assert.equal(title.scale, 4);
  assert.ok(title.x + title.width / 2 < box.x || title.x - title.width / 2 > box.x + box.width);
  assert.deepEqual(title.bounds, bounds);
});

test("kín hàng trên và tiêu đề quá rộng thì đặt ngoài cây, giữ nguyên đáy", () => {
  const title = placeTitle({ ...options, boxes: [bounds], maxWidth: 80 });
  assert.equal(title.width, 80);
  assert.ok(title.y + title.height < bounds.y);
  assert.ok(title.bounds.y < title.y);
  assert.equal(title.bounds.y + title.bounds.height, bounds.y + bounds.height);
});
