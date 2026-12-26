import test from "node:test";
import assert from "node:assert/strict";
import { assignRails } from "../src/features/tree/model/scene/rails.js";
import { UNION_RAIL_GAP } from "../src/features/tree/model/config.js";

function family(familyId, parentX, childX, childY = 250) {
  return {
    familyId,
    parentNode: { x: parentX, y: 0, width: 20, height: 60 },
    childNodes: [{ x: childX, y: childY, width: 20, height: 60 }],
  };
}

test("hai thanh giao nhau trong cùng cụm tách tầng, hai gia đình độc lập giữ mặc định", () => {
  const first = family(1, 0, 200);
  const second = family(2, 50, 150);
  const other = family(3, 0, 200);
  assignRails([first, second, other], new Map([
    [1, { hubIds: [1] }], [2, { hubIds: [1] }], [3, { hubIds: [9] }],
  ]));
  assert.equal(Math.abs(first.railY - second.railY), UNION_RAIL_GAP);
  assert.ok(Math.min(first.railY, second.railY) > 60);
  assert.ok(Math.max(first.railY, second.railY) <= 250 - 28);
  assert.equal(other.railY, undefined);
});

test("cụm nối gián tiếp qua hôn nhân ở giữa vẫn tránh trùng cả ba thanh", () => {
  const rows = [1, 2, 3].map((id) => family(id, 0, 200));
  assignRails(rows, new Map([
    [1, { hubIds: [1] }], [3, { hubIds: [2] }], [2, { hubIds: [1, 2], belowUnionY: 90 }],
  ]));
  assert.equal(new Set(rows.map((row) => row.railY)).size, 3);
  assert.ok(rows.every((row) => row.railY > 90));
});

test("không ép tầng khi hai thanh rời nhau hoặc khe giữa hai đời không đủ", () => {
  const anchors = new Map([[1, { hubIds: [1] }], [2, { hubIds: [1] }]]);
  for (const rows of [
    [family(1, 0, 50), family(2, 100, 150)],
    [family(1, 0, 100, 80), family(2, 20, 120, 80)],
  ]) {
    assignRails(rows, anchors);
    assert.ok(rows.every((row) => row.railY === undefined));
  }
});
