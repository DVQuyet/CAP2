import test from "node:test";
import assert from "node:assert/strict";
import { mergeTargets, isResolved, planBulkDecisions } from "../src/features/tree/model/gedcomImport.js";

test("chỉ gộp với id đã lưu, không dùng tham chiếu nội bộ hoặc số vượt giới hạn chính xác", () => {
  const saved = { id: "7" };
  const row = { candidates: [
    { importRef: "@I2@" }, saved, { id: 0 }, { id: -1 }, { id: 1.5 }, { id: Number.MAX_SAFE_INTEGER + 1 },
  ] };
  assert.deepEqual(mergeTargets(row), [saved]);
  assert.equal(isResolved(row, { action: "merge", targetPersonId: 7 }), true);
  assert.equal(isResolved(row, { action: "merge", targetPersonId: -1 }), false);
});

test("id số và chuỗi trỏ cùng người thì không tự gộp hai bản ghi trùng tên", () => {
  const rows = [
    { importRef: "@I1@", candidates: [{ id: 7, display_name: "Hòa" }] },
    { importRef: "@I2@", candidates: [{ id: "7", display_name: "Hòa" }] },
    { importRef: "@I3@", candidates: [{ id: 8 }, { importRef: "@I1@" }] },
  ];
  const selected = new Set(rows.map((row) => row.importRef));
  const plan = planBulkDecisions(rows, selected, {}, "merge");
  assert.deepEqual(plan.changes, { "@I3@": { action: "merge", targetPersonId: 8 } });
  assert.equal(plan.remaining, 2);
});

test("không có đích đã lưu thì vẫn cần quyết định thủ công", () => {
  const row = { importRef: "@I1@", candidates: [] };
  assert.deepEqual(mergeTargets(row), []);
  assert.equal(isResolved(row, { action: "merge", targetPersonId: 7 }), false);
  assert.equal(isResolved(row, { action: "skip" }), true);
});
