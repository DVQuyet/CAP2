import test from "node:test";
import assert from "node:assert/strict";
import { scopeNeedsPerson, branchPersonIds, EXPORT_SCOPE } from "../src/features/tree/model/export/scope.js";

test("chỉ ba kiểu xuất theo nhánh cần chỉ định một người", () => {
  const required = Object.values(EXPORT_SCOPE).filter(scopeNeedsPerson);
  assert.deepEqual(new Set(required), new Set(["ancestors", "descendants", "both"]));
  assert.equal(scopeNeedsPerson(null), false);
  assert.equal(scopeNeedsPerson("unknown"), false);
});

const tree = {
  people: [1, 2, 3, 4, 5].map((id) => ({ id })),
  families: [{ id: 10, father_id: 1, mother_id: 3 }, { id: 20, father_id: 2, mother_id: 4 }],
  childRows: [{ family_id: 10, person_id: 2 }, { family_id: 20, person_id: 1 }],
};

test("chu trình hai đời dừng ở tập tổ tiên, bỏ người ngoài nhánh", () => {
  assert.deepEqual(branchPersonIds("ancestors", "1", tree), new Set([1, 2, 3, 4]));
});

test("nhánh con cháu có chu trình chỉ thêm mỗi người phối ngẫu một lần", () => {
  assert.deepEqual(branchPersonIds("descendants", 2, tree), new Set([1, 2, 3, 4]));
});

test("phân biệt người không còn trong cây với người chưa có quan hệ", () => {
  assert.deepEqual(branchPersonIds("both", 99, tree), new Set());
  assert.deepEqual(branchPersonIds("both", 5, tree), new Set([5]));
});
