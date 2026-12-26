import test from "node:test";
import assert from "node:assert/strict";
import "./helpers.reactHarness.js";

const { relationLinkedIds } = await import("../src/features/tree/utils/tree-editor/relationCandidates.js");
const families = [
  { id: 10, father_id: "1", mother_id: 2 },
  { id: "11", father_id: 1, mother_id: 3 },
  { id: 12, father_id: 1, mother_id: null },
  { id: 13, father_id: 4, mother_id: 5 },
];
const rows = [
  { family_id: 10, person_id: 6, child_type: "adopted" },
  { family_id: "13", person_id: "6", child_type: "biological" },
  { family_id: 11, person_id: 7 },
  { family_id: 12, person_id: "7" },
  { family_id: 12, person_id: 0 },
  { family_id: 13, person_id: 8 },
];

test("lấy cả hai phía từ gia đình ruột dù liên kết nuôi xuất hiện trước", () => {
  assert.deepEqual(relationLinkedIds("father", { id: 6 }, families, rows), new Set([4]));
  assert.deepEqual(relationLinkedIds("mother", { id: 6 }, families, rows), new Set([5]));
});

test("gộp con của nhiều gia đình, bỏ trùng, id rỗng và con nhà khác", () => {
  assert.deepEqual(relationLinkedIds("child", { id: "1" }, families, rows), new Set([6, 7]));
  assert.deepEqual(relationLinkedIds("child", { id: 3 }, families, rows), new Set([7]));
});

test("lấy người phối ngẫu từ cả hai phía và bỏ ô chưa có người", () => {
  assert.deepEqual(relationLinkedIds("spouse", { id: 1 }, families, rows), new Set([2, 3]));
  assert.deepEqual(relationLinkedIds("spouse", { id: 2 }, families, rows), new Set([1]));
});

test("không có người nguồn hoặc liên kết trỏ tới gia đình đã mất thì trả tập rỗng", () => {
  assert.deepEqual(relationLinkedIds("child", null, families, rows), new Set());
  assert.deepEqual(relationLinkedIds("mother", { id: 6 }, [], rows), new Set());
});
