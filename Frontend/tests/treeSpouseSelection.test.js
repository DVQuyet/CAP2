import test from "node:test";
import assert from "node:assert/strict";
import "./helpers.reactHarness.js";

const { findSpouse, hasDifferentSpouse, getActiveFamiliesForPerson } = await import("../src/features/tree/utils/tree-editor/treeRelations.js");
const people = [
  { id: 1 }, { id: 2 }, { id: 3, is_living: "0" }, { id: 4, death_date: "2005-08-20" }, { id: 5, is_living: 1 },
];
const families = [
  { father_id: 1, mother_id: 2, relationship_status: "divorced" },
  { father_id: 1, mother_id: 3 },
  { father_id: 1, mother_id: 4 },
  { father_id: "1", mother_id: "5" },
];

test("chọn người còn sống ở hôn nhân hiện tại thay vì người đầu danh sách", () => {
  assert.deepEqual(getActiveFamiliesForPerson(1, families, people), [families[3]]);
  assert.equal(findSpouse(people[0], families, people), people[4]);
  assert.equal(findSpouse(people[4], families, people), people[0]);
});

test("kiểm tra hôn nhân khác bỏ qua người đã chọn và liên kết đã kết thúc", () => {
  assert.equal(hasDifferentSpouse(1, "5", families, people), false);
  assert.equal(hasDifferentSpouse(1, 2, families, people), true);
});

test("không có gia đình hiện tại thì tìm trong lịch sử, thiếu người thì trả null", () => {
  assert.equal(findSpouse(people[0], families.slice(0, 2), people), people[1]);
  assert.equal(findSpouse(null, families, people), null);
  assert.equal(findSpouse({ id: 9 }, families, people), null);
});
