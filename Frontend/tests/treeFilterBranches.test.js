import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFamilyIndexes, filterTreeData, getAncestorPathIds, getHiddenDescendantIds, getRelatedRootViewIds,
} from "../src/features/tree/utils/treeFilter.js";

const people = [1, 2, 3, 4, 5, 6].map((id) => ({ id }));
const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3, mother_id: 5 }];
const rows = [{ family_id: 10, person_id: 3 }, { family_id: 10, person_id: 4 }, { family_id: 11, person_id: 6 }];

test("xem từ một gốc gồm cha mẹ, con và vợ chồng, không kéo cả nhánh anh em", () => {
  assert.deepEqual(getRelatedRootViewIds("3", people, families, rows), new Set([1, 2, 3, 5, 6]));
  assert.deepEqual(getRelatedRootViewIds(99, people, families, rows), new Set([1, 2, 3, 4, 5, 6]));
  assert.deepEqual(getRelatedRootViewIds(null), new Set());
});

test("chọn dòng chính thừa tự vẫn truy ra cả tổ tiên ruột và nuôi", () => {
  const all = [...families, { id: 12, mother_id: 4 }];
  const children = [...rows, { family_id: 12, person_id: 6, child_type: "heir", is_primary_lineage: 1 }];
  const indexes = buildFamilyIndexes(people, all, children);
  assert.equal(indexes.childFamilyByPersonId.get(6).id, 12);
  assert.deepEqual(getAncestorPathIds(6, people, all, children), new Set([1, 2, 3, 4, 5]));
});

test("lọc người loại cả quan hệ và dòng con treo khi một đầu bị ẩn", () => {
  const visible = filterTreeData(people, families, rows, ["1", "2", "3", "6"]);
  assert.deepEqual(visible.people.map((person) => person.id), [1, 2, 3, 6]);
  assert.deepEqual(visible.families, [families[0]]);
  assert.deepEqual(visible.childRows, [rows[0]]);
});

const cycle = [{ id: 10, father_id: 1 }, { id: 11, father_id: 2 }];
const cyclicRows = [{ family_id: 10, person_id: 2 }, { family_id: 11, person_id: 1 }];

test("chu trình không làm người đang xem thành tổ tiên của chính mình", {
  todo: "getAncestorIds thêm lại gốc trước khi kiểm tra visited",
}, () => {
  assert.deepEqual(getAncestorPathIds(1, people, cycle, cyclicRows), new Set([2]));
});

test("thu nhánh có chu trình vẫn phải giữ thẻ gốc để mở lại", {
  todo: "getDescendantIds thêm lại gốc vào danh sách ẩn khi gặp cạnh quay về",
}, () => {
  assert.deepEqual(getHiddenDescendantIds([1], people, cycle, cyclicRows), new Set([2]));
});
