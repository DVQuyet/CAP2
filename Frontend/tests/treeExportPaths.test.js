import test from "node:test";
import assert from "node:assert/strict";
import { pathNumbers, computeContentBounds } from "../src/features/tree/model/export/exportMath.js";

test("giữ thứ tự tọa độ âm và thập phân khi các lệnh nối sát nhau", () => {
  assert.deepEqual(pathNumbers("M-12.5,0L4-6.25L0,9Z"), [-12.5, 0, 4, -6.25, 0, 9]);
});

test("đọc cả điểm điều khiển và điểm cuối của đường cong", () => {
  assert.deepEqual(pathNumbers("M0 0 Q10 12 20 0 C25 0 25 15 40 15"), [0, 0, 10, 12, 20, 0, 25, 0, 25, 15, 40, 15]);
});

test("không thêm gốc tọa độ khi thiếu đường hoặc chỉ có lệnh", () => {
  for (const path of [null, undefined, "", "M L Z"]) assert.deepEqual(pathNumbers(path), []);
});

test("tọa độ lẻ cuối đường không tạo điểm ghép với đường kế tiếp", () => {
  const paths = ["M-1.5 3 L999", "M4 6"];
  assert.deepEqual(pathNumbers(paths[0]), [-1.5, 3, 999]);
  assert.deepEqual(computeContentBounds([], paths, 1), { x: -3, y: 2, width: 8, height: 5 });
});
