import test from "node:test";
import assert from "node:assert/strict";
import { bloodLineIds } from "../src/features/tree/model/editorLineage.js";

test("Nhiều gốc độc lập chỉ quét danh sách gia đình một lần để tô màu trực hệ", () => {
  let reads = 0;
  const founders = new Set();
  const families = Array.from({ length: 1000 }, (_, index) => {
    const father = index * 2 + 1;
    founders.add(father);
    founders.add(father + 1);
    return {
      father_id: String(father),
      get mother_id() {
        reads++;
        return String(father + 1);
      },
    };
  });
  const ids = bloodLineIds(families, new Set(), founders);
  assert.deepEqual([...ids], families.map((family) => Number(family.father_id)));
  assert.ok(reads <= families.length, `Đã đọc mother_id ${reads} lần`);
});

test("Vợ thủy tổ vẫn được tô nếu thuộc trực hệ, giữ cả người gốc có chồng ngoài tập gốc", () => {
  const direct = new Set([2, 6]);
  const families = [
    { father_id: 1, mother_id: 2 },
    { father_id: 1, mother_id: 3 },
    { father_id: 7, mother_id: 4 },
    { father_id: 5 },
  ];
  const founders = new Set([1, 2, 3, 4, 5]);
  assert.deepEqual([...bloodLineIds(families, direct, founders)], [2, 6, 1, 4, 5]);
  assert.deepEqual([...direct], [2, 6]);
});
