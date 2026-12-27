import test from "node:test";
import assert from "node:assert/strict";
import { buildFamilyIndexes, getAncestorIds, getDescendantIds } from "../src/features/tree/utils/treeFilter.js";

test("Duyệt sâu qua nhiều gia đình, giữ thứ tự và chỉ thăm mỗi người một lần kể cả khi có vòng", () => {
  const people = [1, 2, 3, 4, 5].map((id) => ({ id }));
  const families = [
    { id: 1, father_id: 2, mother_id: 3 },
    { id: 2, father_id: 4 },
    { id: 3, father_id: 5 },
    { id: 4, father_id: 1 },
  ];
  const indexes = buildFamilyIndexes(people, families, [
    { family_id: 1, person_id: 1 },
    { family_id: 2, person_id: 1, child_type: "adopted" },
    { family_id: 3, person_id: 2 },
    { family_id: 3, person_id: 3 },
    { family_id: 4, person_id: 5 },
  ]);
  assert.deepEqual([...getAncestorIds("1", indexes)], [2, 5, 3, 4]);
  assert.deepEqual([...getDescendantIds(5, indexes)], [2, 1, 3]);
  const visited = new Set([2]);
  assert.deepEqual([...getAncestorIds(1, indexes, visited)], [3, 5, 4]);
  assert.deepEqual([...visited], [2, 1, 3, 5, 4]);
  assert.deepEqual([...getAncestorIds(1, indexes, visited)], []);
});

test("Chuỗi 16.383 người không tràn ngăn xếp theo cả hai chiều", () => {
  const people = Array.from({ length: 16383 }, (_, i) => ({ id: i + 1 }));
  const indexes = buildFamilyIndexes(people,
    people.map(({ id }) => ({ id, father_id: id })),
    people.slice(1).map(({ id }) => ({ family_id: id - 1, person_id: id })));
  const ids = people.map(({ id }) => id);
  assert.deepEqual([...getDescendantIds(1, indexes)], ids.slice(1));
  assert.deepEqual([...getAncestorIds(ids.length, indexes)], ids.slice(0, -1).reverse());
});
