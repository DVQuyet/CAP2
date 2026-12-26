import test from "node:test";
import assert from "node:assert/strict";
import {
  birthTime, normalizePerson, personSort, siblingSort, sortChildrenForFamily,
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
