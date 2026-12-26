import test from "node:test";
import assert from "node:assert/strict";
import { buildGenerationLanes, nodeIntersectsRect, normalizeSelectionRect } from "../src/features/tree/model/editorGeometry.js";
import { bloodLineIds, countChildren, directLineageIds, lineageControls, relatedPersonIds } from "../src/features/tree/model/editorLineage.js";
import { dragPreview } from "../src/features/tree/utils/tree-editor/dragPreview.js";

test("dải đời chỉ hiện khi bật và có nhiều đời, xếp theo đời và phủ hết các thẻ", () => {
  const nodes = [
    { generation: 2, x: 150, y: 300, width: 120, height: 90 },
    { generation: 1, x: 180, y: 40, width: 100, height: 100 },
    { generation: 2, x: 320, y: 270, width: 140, height: 100 },
  ];
  assert.deepEqual(buildGenerationLanes(nodes, false), []);
  assert.deepEqual(buildGenerationLanes(nodes.slice(0, 1), true), []);
  assert.deepEqual(buildGenerationLanes(nodes, true), [
    { generation: 1, left: 30, top: 22, width: 470, height: 136, striped: false },
    { generation: 2, left: 30, top: 252, width: 470, height: 156, striped: true },
  ]);
});

test("kéo ngược vùng chọn vẫn tính cả thẻ chạm cạnh", () => {
  const rect = normalizeSelectionRect({ x: 200, y: 300 }, { x: 120, y: 90 });
  assert.deepEqual(rect, { x: 120, y: 90, width: 80, height: 210 });
  assert.ok(nodeIntersectsRect({ x: 20, y: 100, width: 100, height: 50 }, rect));
  assert.ok(!nodeIntersectsRect({ x: 201, y: 100, width: 100, height: 50 }, rect));
});

test("tô sáng người, cặp và đường quan hệ giữ đúng các tập id", () => {
  const people = [1, 2, 3, 4].map((id) => ({ id, generation: id < 3 ? 1 : 2 }));
  const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3, mother_id: 4 }];
  const rows = [{ family_id: 10, person_id: 3 }];
  const related = (...args) => relatedPersonIds(people, families, rows, ...args);
  const path = { nodeIds: new Set([1, 3]) };
  assert.equal(related(path, null, "person", null), path.nodeIds);
  assert.deepEqual(related(path, 1, "person", null), new Set([1, 2, 3, 4]));
  const couple = { personIds: [1, 2], children: [people[2]] };
  assert.deepEqual(related(null, null, "couple", couple), new Set([1, 2, 3]));
  const direct = directLineageIds(people, families, rows);
  assert.deepEqual(bloodLineIds(families, direct, new Set([1, 2])), new Set([1, 3]));
  assert.deepEqual(countChildren(families, rows), new Map([[1, 1], [2, 1]]));
  assert.deepEqual(lineageControls(people, families, rows).get(1).descendantIds, [3]);
});

test("kéo chỉ vẽ giá trị mới nhất mỗi khung, thả trước khung chờ thì chốt hoặc hủy đúng một lần", () => {
  const pending = new Map();
  const paints = [];
  const preview = dragPreview((value) => paints.push(value), {
    requestAnimationFrame(fn) { const id = pending.size; pending.set(id, fn); return id; },
    cancelAnimationFrame(id) { pending.delete(id); },
  });
  preview.schedule(1);
  preview.schedule(2);
  assert.deepEqual(paints, []);
  assert.equal(pending.size, 1);
  const paint = pending.get(0);
  pending.clear();
  paint();
  preview.schedule(3);
  preview.cancel();
  preview.schedule(4);
  preview.flush();
  preview.flush();
  assert.equal(pending.size, 0);
  assert.deepEqual(paints, [2, 4]);
});
