import test from "node:test";
import assert from "node:assert/strict";
import { getHiddenDescendantIds } from "../src/features/tree/utils/treeFilter.js";

test("Khi đã mở hết nhánh, không lập chỉ mục lại và không dùng chung tập ẩn giữa các lần lọc", () => {
  let reads = 0;
  const people = [{ get id() { reads++; return 1; } }, { id: 2 }, { id: 3 }];
  const families = [{ id: 1, father_id: 1 }, { id: 2, father_id: 2, mother_id: 3 }];
  const rows = [{ family_id: 1, person_id: 2 }];
  const hidden = getHiddenDescendantIds([], people, families, rows);
  hidden.add(1);
  assert.deepEqual(getHiddenDescendantIds([], people, families, rows), new Set());
  assert.equal(reads, 0);
  assert.deepEqual(getHiddenDescendantIds(["1"], people, families, rows), new Set([2, 3]));
  assert.ok(reads > 0);
});
