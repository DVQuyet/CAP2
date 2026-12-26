import test from "node:test";
import assert from "node:assert/strict";
import { expectedRaster } from "../src/features/tree/utils/tree-editor/treeExportRaster.js";

function preview(t, device, page, scale) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else Reflect.deleteProperty(globalThis, "navigator");
  });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: device });
  return expectedRaster(page, scale);
}

const wide = { width: 20000, height: 100 };

test("trên máy tính giữ độ nét yêu cầu nếu cả hai cạnh còn trong giới hạn", (t) => {
  assert.deepEqual(preview(t, { userAgent: "Desktop" }, wide, "3"), {
    requested: 3, scale: 3, limited: false, pixelWidth: 60000, pixelHeight: 300,
  });
});

test("máy báo di động bị giới hạn theo diện tích dù mỗi cạnh đủ nhỏ", (t) => {
  const page = { width: 4000, height: 4000 };
  const info = preview(t, { userAgentData: { mobile: true } }, page, 3);
  assert.deepEqual(info, { requested: 3, scale: 2, limited: true, pixelWidth: 8000, pixelHeight: 8000 });
});

test("máy 4 GB hạ độ nét và làm tròn xuống để cạnh dài không vượt 16384", (t) => {
  const info = preview(t, { deviceMemory: 4, userAgentData: { mobile: false } }, wide, 2);
  assert.equal(info.limited, true);
  assert.equal(info.scale, 0.819);
  assert.ok(info.pixelWidth <= 16384);
  assert.ok(Math.abs(info.pixelWidth - 16380) <= 1);
  assert.equal(info.pixelHeight, 81);
});

test("iPad báo Macintosh có nhiều điểm chạm vẫn dùng giới hạn di động", (t) => {
  const info = preview(t, { userAgent: "Macintosh", maxTouchPoints: 5 }, wide, 1);
  assert.equal(info.limited, true);
  assert.equal(info.scale, 0.819);
});
