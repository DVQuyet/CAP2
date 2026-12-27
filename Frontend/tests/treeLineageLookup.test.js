import test from "node:test";
import assert from "node:assert/strict";
import { createLineageLookup } from "../src/features/tree/model/lineageLookup.js";
import { lineageControls } from "../src/features/tree/model/editorLineage.js";
import { buildFamilyIndexes, getAncestorIds, getDescendantIds } from "../src/features/tree/utils/treeFilter.js";

test("Chỉ duyệt chiều cần hiển thị, dùng lại kết quả cho thẻ quay lại vùng vẽ", () => {
  const people = Array.from({ length: 4095 }, (_, i) => ({ id: i + 1 }));
  const families = people.map(({ id }) => ({ id, father_id: id }));
  const rows = people.slice(1).map(({ id }) => ({ family_id: id >> 1, person_id: id }));
  const indexes = buildFamilyIndexes(people, families, rows);
  const reads = { parents: 0, children: 0 };
  for (const [name, links] of [["parents", indexes.parentsByChildId], ["children", indexes.childrenByParentId]]) {
    const get = links.get.bind(links);
    links.get = (id) => {
      reads[name]++;
      return get(id);
    };
  }
  const cards = createLineageLookup(indexes);
  const card = cards.get(2);
  assert.deepEqual(reads, { parents: 0, children: 0 });
  assert.equal(card.hasAncestors, true);
  assert.deepEqual(card.ancestorIds, [1]);
  assert.equal(card.hasDescendants, true);
  assert.deepEqual(reads, { parents: 2, children: 1 });
  assert.equal(card.descendantIds.length, 2046);
  const after = { ...reads };
  assert.equal(cards.get(2).descendantIds, card.descendantIds);
  assert.equal(cards.get(2).ancestorIds, card.ancestorIds);
  assert.deepEqual(reads, after);
  assert.equal(cards.get(5000), undefined);
  assert.equal(cards.get(NaN), undefined);
  assert.deepEqual(lineageControls(people, [], []).get(2).ancestorIds, []);
});

test("Cờ và số trên thẻ khớp đường trực hệ khi có cha mẹ nuôi, trùng, tự nối và vòng", () => {
  const people = ["1", 2, 3, 4, 5].map((id) => ({ id }));
  const families = [
    { id: 1, father_id: "1", mother_id: 2 },
    { id: 2, father_id: 3 },
    { id: 3, father_id: 4 },
    { id: 4, father_id: 5 },
  ];
  const rows = [
    { family_id: 1, person_id: 3 },
    { family_id: 1, person_id: 4 },
    { family_id: 2, person_id: 4, child_type: "adopted" },
    { family_id: 3, person_id: 1 },
    { family_id: 4, person_id: 5 },
  ];
  const indexes = buildFamilyIndexes(people, families, rows);
  const cards = lineageControls(people, families, rows);
  for (const id of indexes.peopleById.keys()) {
    const card = cards.get(id);
    const ancestors = getAncestorIds(id, indexes);
    const descendants = getDescendantIds(id, indexes);
    assert.equal(card.hasAncestors, ancestors.size > 0);
    assert.equal(card.hasDescendants, descendants.size > 0);
    assert.deepEqual(card.ancestorIds, [...ancestors]);
    assert.deepEqual(card.descendantIds, [...descendants]);
  }
});
