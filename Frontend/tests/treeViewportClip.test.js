import test from "node:test";
import assert from "node:assert/strict";
import { clipToScreen } from "../src/features/tree/model/viewportFocus.js";

const screen = { width: 1280, height: 800 };

test("khung cây dài quá mép dưới cửa sổ: chỉ tính phần còn nhìn thấy", () => {
  const rect = { left: 313, top: 447, width: 934, height: 632 };
  const full = { x: 0, y: 0, width: 934, height: 632 };
  assert.deepEqual(clipToScreen(full, rect, screen), { x: 0, y: 0, width: 934, height: 353 });
});

test("khung cây nằm trọn trong cửa sổ: giữ nguyên", () => {
  const rect = { left: 300, top: 120, width: 900, height: 600 };
  const area = { x: 420, y: 0, width: 480, height: 600 };
  assert.deepEqual(clipToScreen(area, rect, screen), area);
});

test("khung cây đã cuộn lên quá mép trên: bỏ phần khuất phía trên", () => {
  const rect = { left: 0, top: -200, width: 1280, height: 700 };
  const full = { x: 0, y: 0, width: 1280, height: 700 };
  assert.deepEqual(clipToScreen(full, rect, screen), { x: 0, y: 200, width: 1280, height: 500 });
});

test("phần còn trong cửa sổ quá nhỏ: dùng lại vùng cũ", () => {
  const rect = { left: 0, top: 700, width: 1280, height: 600 };
  const full = { x: 0, y: 0, width: 1280, height: 600 };
  assert.deepEqual(clipToScreen(full, rect, screen), full);
});
