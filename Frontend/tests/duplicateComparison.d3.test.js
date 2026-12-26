import test from "node:test";
import assert from "node:assert/strict";
import { buildCompareRows, normalizeReasons, removePairByKey } from "../src/features/duplicates/duplicateHelpers.js";

test("điểm dạng chuỗi được đổi thành số trước khi xác định chiều điểm", () => {
  const reasons = normalizeReasons([
    { code: "generation_far", points: "-12" },
    { code: "same_generation", points: "3" },
    { code: "name_similar", points: "?" },
  ]);
  assert.deepEqual(reasons.map(r => [r.points, r.negative]), [[-12, true], [3, false], [0, false]]);
});

test("so sánh giữ số 0, phân biệt tên khác dấu và đồng nhất trường thiếu với null", () => {
  const rows = buildCompareRows({ name: "Hòa", gender: 0, mother: null }, { name: "Hóa" });
  assert.deepEqual(rows.filter(r => r.differs).map(r => r.field), ["name", "gender"]);
  assert.deepEqual(rows.find(r => r.field === "gender"), { field: "gender", left: 0, right: null, differs: true });
});

test("chỉ đưa các trường so sánh vào bảng, không kéo theo liên hệ trong hồ sơ", () => {
  const rows = buildCompareRows({ email: "a@example.test", phone: "123" }, { address: "Hà Nội" });
  assert.deepEqual(rows.map(r => r.field), ["name", "gender", "generation", "birth", "death", "father", "mother"]);
  assert.ok(rows.every(r => !r.differs));
});

test("bỏ mọi bản lặp của cặp đã xử lý, giữ cặp chung một người và danh sách gốc", () => {
  const pairs = ["1-2", "1-20", "1-2", "2-3"].map(key => ({ key }));
  assert.deepEqual(removePairByKey(pairs, "1-2").map(p => p.key), ["1-20", "2-3"]);
  assert.equal(pairs.length, 4);
});
