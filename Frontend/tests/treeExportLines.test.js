import test from "node:test";
import assert from "node:assert/strict";
import { lineSvg } from "../src/features/tree/utils/tree-editor/treeExportCards.js";

const palette = { line: "gray", lineStrong: "black" };
const draw = (line) => lineSvg({ d: "M0 0L5 5", ...line }, palette, 1.5);

test("bỏ điểm điều khiển và đường không có hình học khỏi bản in", () => {
  assert.equal(draw({ type: "route-control" }), "");
  assert.equal(draw({ d: null }), "");
  assert.equal(lineSvg(null, palette, 1), "");
});

test("đường hôn nhân và đường cấp gốc đậm hơn nhánh con", () => {
  assert.match(draw({ type: "spouse", branchLevel: 2 }), /stroke="black"/);
  assert.match(draw({ branchLevel: 0 }), /stroke="black"/);
  assert.match(draw({ branchLevel: 1 }), /stroke="gray" stroke-width="1.5"/);
});

test("phân biệt nét liền, nét đứt và nét chấm của các quan hệ", () => {
  assert.doesNotMatch(draw({}), /stroke-dasharray/);
  for (const variant of ["ended", "adoptive"]) assert.match(draw({ variant }), /stroke-dasharray="8 6"/);
  for (const variant of ["step", "concubine"]) assert.match(draw({ variant }), /stroke-dasharray="2 6"/);
});

test("dấu nháy trong dữ liệu đường không được mở thuộc tính SVG mới", () => {
  const svg = draw({ d: 'M1 2" id="x&y' });
  assert.match(svg, /M1 2&quot; id=&quot;x&amp;y/);
  assert.doesNotMatch(svg, / id="x/);
});
