import test from "node:test";
import assert from "node:assert/strict";
import { familyCounts, personAge } from "../src/features/tree/model/personFacts.js";

const TODAY = "2026-12-26";

test("tuổi hiện tại trừ một khi chưa tới sinh nhật", () => {
  assert.deepEqual(personAge({ birth_date: "1990-07-07", is_living: 1 }, TODAY), { age: 36, approximate: false, deceased: false });
  assert.equal(personAge({ birth_date: "1990-12-27", is_living: 1 }, TODAY).age, 35);
  assert.deepEqual(personAge({ birth_date: "1990-01-01", birth_date_precision: "year", is_living: 1 }, TODAY), { age: 36, approximate: true, deceased: false });
});

test("người đã mất tính tới ngày mất", () => {
  assert.deepEqual(personAge({ birth_date: "1930-02-10", death_date: "2005-08-20", is_living: 0 }, TODAY), { age: 75, approximate: false, deceased: true });
  assert.equal(personAge({ birth_date: "1930-09-10", death_date: "2005-08-20", is_living: 0 }, TODAY).age, 74);
  assert.equal(personAge({ birth_date: "1930-02-10", death_date: "2005-01-01", death_date_precision: "year", is_living: 0 }, TODAY).approximate, true);
});

test("thiếu dữ liệu thì không đoán tuổi", () => {
  assert.equal(personAge({ birth_date: "1930-02-10", is_living: 0 }, TODAY), null);
  assert.equal(personAge({ birth_date: "1930-02-10", is_living: null }, TODAY), null);
  assert.equal(personAge({ birth_date: null, is_living: 1 }, TODAY), null);
  assert.equal(personAge({ birth_date: "1930-01-01", birth_date_precision: "unknown", is_living: 1 }, TODAY), null);
  assert.equal(personAge({ birth_date: "1700-01-01", is_living: 1 }, TODAY), null);
  assert.equal(personAge({ birth_date: "2027-01-01", is_living: 1 }, TODAY), null);
});

test("đếm con và con cháu, mỗi người một lần dù có hai gia đình", () => {
  const people = [1, 2, 3, 4, 5].map((id) => ({ id }));
  const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3 }, { id: 12, father_id: 1 }];
  const rows = [{ family_id: 10, person_id: 3 }, { family_id: 12, person_id: 3 }, { family_id: 10, person_id: 4 }, { family_id: 11, person_id: 5 }];
  assert.deepEqual(familyCounts(1, people, families, rows), { children: 2, descendants: 3 });
  assert.deepEqual(familyCounts(5, people, families, rows), { children: 0, descendants: 0 });
});
