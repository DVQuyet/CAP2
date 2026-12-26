import test from "node:test";
import assert from "node:assert/strict";
import {
  birthTime, normalizePerson, personSort, siblingSort, sortChildrenForFamily, steadySort,
} from "../src/features/tree/model/personOrder.js";

test("chuẩn hóa id và vị trí, giữ nguyên dữ liệu gốc khi thiếu đời", () => {
  const raw = Object.freeze({ id: "7", account_id: "12", generation: "0", tree_x: "12.6", tree_y: "?" });
  const person = normalizePerson(raw);
  assert.deepEqual([person.id, person.account_id, person.role_id], [7, 12, null]);
  assert.deepEqual([person.generation, person.tree_x, person.tree_y], [1, 13, 0]);
  assert.equal(birthTime(person), null);
});

test("ngày sinh Việt Nam và ISO cùng ngày thì xét thứ tự con trước vị trí thẻ", () => {
  const a = { id: 1, birth_date: "04/07/2025", tree_x: 0 };
  const b = { id: 2, birth_date: "2025-07-04", tree_x: 100 };
  assert.equal(birthTime(a), Date.UTC(2025, 6, 4));
  assert.equal(birthTime(a), birthTime(b));
  assert.ok(personSort(a, b) < 0);
  assert.ok(siblingSort({ person: a, sort_order: 2 }, { person: b, sort_order: 1 }) > 0);
});

test("ngày sinh rõ ràng ưu tiên hơn con thứ, ngày ước lượng nhường cho con thứ", () => {
  const older = { id: 2, birth_date: "2025-07-04" };
  const younger = { id: 1, birth_date: "2026-02-16" };
  const rows = Object.freeze([{ person: younger, sort_order: 1 }, { person: older, sortOrder: 2 }]);
  assert.deepEqual(sortChildrenForFamily(rows), [rows[1], rows[0]]);
  const estimated = { ...older, birth_date_precision: "approximate" };
  const uncertain = [{ person: estimated, sortOrder: 2 }, rows[0]];
  assert.deepEqual(sortChildrenForFamily(uncertain), [rows[0], uncertain[0]]);
});

test("trùng tên và thiếu ngày sinh thì phân thứ tự bằng id, chấp nhận danh sách rỗng", () => {
  const first = { id: 1, display_name: "Đinh Văn Hòa" };
  const second = { ...first, id: 2 };
  assert.deepEqual(sortChildrenForFamily([second, first]), [first, second]);
  assert.deepEqual(sortChildrenForFamily([first]), [first]);
  assert.deepEqual(sortChildrenForFamily(null), []);
});

test("thiếu ngày sinh tạo vòng so sánh: thứ tự con không phụ thuộc thứ tự đưa vào", () => {
  // 3 trước 1 theo ngày sinh, 1 trước 2 và 2 trước 3 theo "con thứ".
  const rows = [
    { person: { id: 1, birth_date: "1920-01-01" }, sort_order: 1 },
    { person: { id: 2, birth_date: null }, sort_order: 3 },
    { person: { id: 3, birth_date: "1915-01-01" }, sort_order: 4 },
  ];
  const ids = (list) => sortChildrenForFamily(list).map((row) => row.person.id);
  const expected = ids(rows);
  for (const order of [[0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    assert.deepEqual(ids(order.map((index) => rows[index])), expected);
  }
});

test("steadySort: phép so bắc cầu thì ra như sort thường, không sửa mảng gốc", () => {
  const list = [{ id: 3, v: 2 }, { id: 1, v: 9 }, { id: 2, v: 2 }];
  const sorted = steadySort(list, (a, b) => a.v - b.v);
  assert.deepEqual(sorted.map((item) => item.id), [2, 3, 1]);
  assert.deepEqual(list.map((item) => item.id), [3, 1, 2]);
  assert.deepEqual(steadySort(null, () => 0), []);
});
