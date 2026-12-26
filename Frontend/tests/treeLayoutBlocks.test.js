import test from "node:test";
import assert from "node:assert/strict";
import {
  blockSpan, emptyBlock, extendContour, minimalShift, packSequential, shiftBlock, topSpan,
} from "../src/features/tree/model/layout/blocks.js";

test("khối rỗng không có bề rộng, hàng trên cùng khác đường bao toàn nhánh", () => {
  const block = packSequential([], 10);
  assert.deepEqual(blockSpan(block), { min: 0, max: 0 });
  extendContour(block.contour, 3, -20, 60);
  extendContour(block.contour, 1, 0, 15);
  extendContour(block.contour, 3, 10, 90);
  assert.deepEqual(blockSpan(block), { min: -20, max: 90 });
  assert.deepEqual(topSpan(block), { min: 0, max: 15 });
});

test("đời con nhô ra xa nhất quyết định khoảng dịch, bỏ qua đời không chung", () => {
  const left = emptyBlock();
  const right = emptyBlock();
  extendContour(left.contour, 1, 0, 20);
  extendContour(left.contour, 2, 0, 80);
  extendContour(left.contour, 3, 0, 200);
  extendContour(right.contour, 1, 0, 20);
  extendContour(right.contour, 2, -10, 30);
  right.positions.set(5, { x: -10, generation: 2 });
  assert.equal(minimalShift(left, right, 10), 100);
  const packed = packSequential([left, right], 10);
  assert.equal(packed.positions.get(5).x, 90);
  assert.deepEqual(packed.contour.get(2), { min: 0, max: 130 });
  assert.equal(right.positions.get(5).x, -10);
});

test("dịch thẻ tham chiếu cùng thẻ chính, giữ khóa gia đình và đời", () => {
  const block = emptyBlock();
  block.positions.set(1, { x: 20, generation: 1 });
  block.refs.set("7:1", { familyId: 7, personId: 1, x: 60, generation: 1 });
  extendContour(block.contour, 1, 20, 80);
  const moved = shiftBlock(block, -40);
  assert.deepEqual(moved.refs.get("7:1"), { familyId: 7, personId: 1, x: 20, generation: 1 });
  assert.equal(moved.positions.get(1).x, -20);
  assert.deepEqual(blockSpan(moved), { min: -20, max: 40 });
  assert.equal(block.refs.get("7:1").x, 60);
});

test("hai nhánh không chung đời vẫn cách nhau theo đường bao toàn khối", () => {
  const left = emptyBlock();
  const right = emptyBlock();
  extendContour(left.contour, 1, -10, 30);
  extendContour(right.contour, 2, 100, 140);
  assert.equal(minimalShift(left, right, 10), -60);
});
