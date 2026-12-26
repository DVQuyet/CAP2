import test from "node:test";
import assert from "node:assert/strict";
import { frameSvg, captionLines } from "../src/features/tree/utils/tree-editor/treeExportFrame.js";

const palette = { accent: "red", gold: "gold" };
const page = { width: 400, height: 300 };

test("hai viền đối xứng theo lề và khoảng cách giữa hai viền", () => {
  const svg = frameSvg(page, { margin: 10, unit: 1 }, palette);
  assert.match(svg, /x="10" y="10" width="380" height="280"/);
  assert.match(svg, /x="22" y="22" width="356" height="256"/);
});

test("bốn góc lật theo cả hai trục khi phóng họa tiết", () => {
  const svg = frameSvg(page, { margin: 10, unit: 2 }, palette);
  const transforms = Array.from(svg.matchAll(/transform="([^"]+)"/g), (match) => match[1]);
  assert.deepEqual(transforms, [
    "translate(34 34) scale(2 2)", "translate(366 34) scale(-2 2)",
    "translate(34 266) scale(2 -2)", "translate(366 266) scale(-2 -2)",
  ]);
});

const caption = {
  t: (key, params) => params?.date ?? params?.name ?? params?.count ?? key,
  clanName: "Họ Đỗ", stats: { generations: 2, people: 4 }, personName: "Đỗ Hòa",
  date: new Date("2025-12-31T17:00:00Z"),
};

test("tiêu đề có dấu và ngày xuất chuyển năm đúng nửa đêm Việt Nam", () => {
  const lines = captionLines({ ...caption, scope: "both" });
  assert.equal(lines.title, "HỌ ĐỖ");
  assert.equal(lines.branch, "Đỗ Hòa");
  assert.match(lines.meta, /01\/01\/2026$/);
});

test("không in tên người đang chọn khi xuất cả cây hoặc thiếu tên nhánh", () => {
  assert.equal(captionLines({ ...caption, scope: "all" }).branch, "");
  assert.equal(captionLines({ ...caption, scope: "ancestors", personName: "" }).branch, "");
});
