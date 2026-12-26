import test from "node:test";
import assert from "node:assert/strict";
import "./helpers.reactHarness.js";

const { relationCandidates } = await import("../src/features/tree/utils/tree-editor/relationCandidates.js");
const source = { id: "1", generation: 3, gender: 1 };
const ids = (relation, people, linked, families) =>
  relationCandidates(relation, source, people, linked, families).map((person) => person.id);

test("loại chính người đang chọn, giữ liên kết cũ ở đầu dù lệch đời hoặc giới tính", () => {
  const people = [{ id: 1 }, { id: 2, gender: 2, generation: 3 }, { id: "3", gender: 1, generation: 8 }];
  assert.deepEqual(ids("spouse", people, new Set([3])), ["3", 2]);
  assert.deepEqual(ids("spouse", people), [2]);
});

test("cha mẹ ưu tiên đời ngay trên, người chưa rõ giới tính vẫn được chọn", () => {
  const people = [
    { id: 2, gender: "1", generation: 1 },
    { id: 3, gender: "2", generation: 1 },
    { id: 4, gender: null, generation: 2 },
  ];
  assert.deepEqual(ids("father", people), [4, 2]);
  assert.deepEqual(ids("mother", people), [4, 3]);
});

test("cùng đời ưu tiên người chưa có hôn nhân khác nhưng không loại người đã kết hôn", () => {
  const people = [2, 3, 4].map((id) => ({ id, gender: 2, generation: id === 4 ? 4 : 3 }));
  const families = [{ father_id: 9, mother_id: "2" }];
  assert.deepEqual(ids("spouse", people, new Set(), families), [3, 2, 4]);
});

test("con đã liên kết đứng trước ứng viên đời kế tiếp, không sắp lại mảng nguồn", () => {
  const people = [{ id: 2, generation: 6 }, { id: 3, generation: 4 }, { id: 4, generation: 1 }];
  assert.deepEqual(ids("child", people, new Set([4])), [4, 3, 2]);
  assert.deepEqual(people.map((person) => person.id), [2, 3, 4]);
  assert.deepEqual(ids("child", null), []);
});

test("phép so thành vòng khi thiếu ngày sinh: thứ tự ứng viên không phụ thuộc thứ tự mảng nguồn", () => {
  // A trước B theo ngày sinh, B trước C và C trước A theo thứ tự hiển thị (C thiếu ngày sinh).
  const a = { id: 11, generation: 4, birth_date: "1980-01-01", display_order: 3 };
  const b = { id: 12, generation: 4, birth_date: "1990-01-01", display_order: 1 };
  const c = { id: 13, generation: 4, display_order: 2 };
  const far = { id: 14, generation: 9 };
  const orders = [[a, b, c, far], [a, c, far, b], [b, a, c, far], [far, b, c, a], [c, a, b, far], [c, far, b, a]];
  const results = orders.map((people) => ids("child", people).join(","));
  assert.deepEqual([...new Set(results)], [results[0]]);
  assert.equal(results[0].endsWith(",14"), true);
  assert.deepEqual(ids("child", [far, c, b, a], new Set([14])).slice(0, 1), [14]);
});
