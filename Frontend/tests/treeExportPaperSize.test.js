import test from "node:test";
import assert from "node:assert/strict";
import { exportNameSize, isPaper, paperSize, PAPER, ORIENTATION } from "../src/features/tree/model/export/paper.js";

test("chỉ nhận khổ cố định, loại chế độ vừa cây và giá trị thiếu", () => {
  for (const value of [PAPER.A2, PAPER.A3, PAPER.A4]) assert.equal(isPaper(value), true);
  for (const value of [PAPER.FIT, "a5", "", null, undefined]) assert.equal(isPaper(value), false);
});

test("xoay A4 đổi cả kích thước vật lý và số điểm ảnh ở 96 dpi", () => {
  assert.deepEqual(paperSize(PAPER.A4, ORIENTATION.PORTRAIT), {
    width: 794, height: 1123, widthMm: 210, heightMm: 297,
  });
  assert.deepEqual(paperSize(PAPER.A4, ORIENTATION.LANDSCAPE), {
    width: 1123, height: 794, widthMm: 297, heightMm: 210,
  });
});

test("cỡ tên làm tròn theo cỡ chữ nhập dạng số hoặc chuỗi", () => {
  assert.equal(exportNameSize("20"), 18);
  assert.equal(exportNameSize(14), 12);
});

test("thiếu cỡ chữ hoặc nhập sai dùng cỡ tên của cây mặc định", () => {
  for (const value of [undefined, null, "lớn", 0]) assert.equal(exportNameSize(value), 15);
});
