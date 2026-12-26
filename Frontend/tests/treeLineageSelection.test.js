import test from "node:test";
import assert from "node:assert/strict";
import { lineageControls } from "../src/features/tree/model/editorLineage.js";

test("Chuyển thẻ được chọn không đọc lại các gia đình, cập nhật quan hệ thì dùng chỉ mục mới", () => {
  const people = [1, 2, 3, 4, 5].map((id) => ({ id }));
  let reads = 0;
  const families = [
    { id: 1, get father_id() { reads++; return 1; }, mother_id: 2 },
    { id: 2, father_id: 3, mother_id: 4 },
  ];
  const rows = [{ family_id: 1, person_id: 3 }, { family_id: 2, person_id: 5 }];
  const cards = lineageControls(people, families, rows);
  const initial = reads;
  assert.ok(initial > 0);
  assert.deepEqual(cards.relatedIds(null, 5, "person"), new Set([1, 2, 3, 4, 5]));
  assert.deepEqual(cards.relatedIds(null, 4, "person"), new Set([3, 4, 5]));
  assert.deepEqual(cards.get(5).ancestorIds, [3, 1, 2, 4]);
  assert.equal(reads, initial);
  const updated = lineageControls(people, families, rows.slice(1));
  assert.deepEqual(updated.relatedIds(null, 5, "person"), new Set([3, 4, 5]));
  assert.deepEqual(updated.get(5).ancestorIds, [3, 4]);
});
