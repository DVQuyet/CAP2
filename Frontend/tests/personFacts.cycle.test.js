import test from "node:test";
import assert from "node:assert/strict";
import { familyCounts } from "../src/features/tree/model/personFacts.js";

test("chu trình không biến người đang xem thành con hoặc hậu duệ của chính họ", () => {
  const people = [1, 3, 5].map((id) => ({ id }));
  const families = [{ id: 10, father_id: 1 }, { id: 11, father_id: 3 }];
  const rows = [
    { family_id: 10, person_id: 3 },
    { family_id: 11, person_id: 5 },
    { family_id: 11, person_id: 1 },
  ];
  assert.deepEqual(familyCounts(1, people, families, rows), { children: 1, descendants: 2 });
  rows.push({ family_id: 10, person_id: 1 });
  assert.deepEqual(familyCounts(1, people, families, rows), { children: 1, descendants: 2 });
});
