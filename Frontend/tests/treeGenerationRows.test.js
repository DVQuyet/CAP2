import test from "node:test";
import assert from "node:assert/strict";
import {
  assignDisplayOrder, findFounderIds, generationY, hasManualPosition,
  simpleGenerationLayout, straightenLineageRows,
} from "../src/features/tree/model/layout/generationRows.js";
import { CANVAS_PADDING, SNAP_SIZE } from "../src/features/tree/model/config.js";

test("chỉ chọn người không có cha mẹ ở đời nhỏ nhất làm thủy tổ", () => {
  const people = [{ id: 1 }, { id: "2" }, { id: 3 }, { id: 4, generation: 2 }];
  const families = [{ id: 10, father_id: 1, mother_id: 2 }];
  const children = [{ family_id: 10, person_id: "3" }];
  assert.deepEqual(findFounderIds(people, families, children), new Set([1, 2]));
  assert.deepEqual(findFounderIds([], [], []), new Set());
});

test("không có liên kết thì căn giữa hàng ngắn và giữ danh sách theo thứ tự đầu vào", () => {
  const [right, top, left] = simpleGenerationLayout([
    { id: 1, generation: 2, display_order: 2 },
    { id: 2 },
    { id: 3, generation: 2, display_order: 1 },
  ]);
  assert.deepEqual([right.id, top.id, left.id], [1, 2, 3]);
  assert.ok(left.tree_x < top.tree_x && top.tree_x < right.tree_x);
  assert.ok(Math.abs(top.tree_x - (left.tree_x + right.tree_x) / 2) <= SNAP_SIZE / 2);
  assert.equal(left.tree_y, right.tree_y);
  assert.ok(top.tree_y < left.tree_y);
  assert.deepEqual(simpleGenerationLayout([]), []);
});

test("nắn đời dịch đều mọi thẻ khỏi lề trái và không làm trôi vị trí khi lặp lại", () => {
  const rows = straightenLineageRows([
    { id: 1, generation: 2, tree_x: -80, tree_y: 1 },
    { id: 2, generation: 1, tree_x: 20, tree_y: 999 },
  ]);
  assert.ok(Math.abs(rows[0].tree_x - CANVAS_PADDING) <= SNAP_SIZE / 2);
  assert.equal(rows[1].tree_x - rows[0].tree_x, 100);
  assert.equal(rows[0].tree_y, generationY(2));
  assert.equal(rows[1].tree_y, generationY(1));
  assert.deepEqual(straightenLineageRows(rows), rows);
  assert.equal(hasManualPosition({ tree_y: -20 }), true);
  assert.equal(hasManualPosition({ tree_x: "0" }), false);
});

test("thứ tự hiển thị bắt đầu lại mỗi đời, trùng tọa độ thì xét id", () => {
  const people = [3, 1, 2].map((id) => ({ id, generation: id === 2 ? 2 : 1, tree_x: 20, tree_y: 20 }));
  assert.deepEqual(assignDisplayOrder(people).map((p) => p.display_order), [1, 0, 0]);
  assert.ok(people.every((p) => p.display_order === undefined));
});
