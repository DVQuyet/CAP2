import test from "node:test";
import assert from "node:assert/strict";
import { createCardContext, nodeSvg } from "../src/features/tree/utils/tree-editor/treeExportCards.js";
import { paletteFor } from "../src/features/tree/utils/tree-editor/treeExportTheme.js";

const box = { x: 10, y: 20, width: 400, height: 160 };
const husband = { id: 1, surname: "Đỗ", first_name: "Hòa", generation: 3 };
const wife = { id: 2, display_name: "Ánh & <An>" };

function context(overview = false) {
  return createCardContext({
    overview, palette: paletteFor(), nameSize: 15, avatars: new Map(), directIds: new Set([1]),
    t: (key) => key,
    measureCtx: { measureText: (value) => ({ width: value.length * 6 }) },
  });
}

test("thẻ trống không để lại nền, thẻ có người thiếu tên dùng nhãn dự phòng", () => {
  assert.equal(nodeSvg({ ...box, person: null }, context()), "");
  assert.match(nodeSvg({ ...box, person: { id: 9 } }, context()), /tree.card.fallbackName/);
});

test("thẻ đôi ngang ghép tên, mã hóa XML và phân biệt hai dải huyết thống", () => {
  const svg = nodeSvg({ ...box, type: "couple", husband, wife }, context());
  assert.match(svg, />Đỗ Hòa</);
  assert.match(svg, />Ánh &amp; &lt;An&gt;</);
  assert.match(svg, /M210 32V168/);
  assert.match(svg, /opacity="1"/);
  assert.match(svg, /opacity="0.38"/);
  assert.match(svg, /♥/);
});

test("thẻ dọc ở chế độ tổng quan bỏ ảnh, nút nối và thông tin đời", () => {
  const svg = nodeSvg({ ...box, type: "couple", cardOrientation: "vertical", husband, wife }, context(true));
  assert.match(svg, /M24 100H396/);
  assert.match(svg, /Đỗ Hòa/);
  assert.doesNotMatch(svg, /<circle|♥|tree.card.generation/);
});

test("thẻ nhắc lại chọn nhãn theo loại con, loại lạ dùng nhãn chung", () => {
  const node = { ...box, type: "reference", person: husband };
  const svg = nodeSvg({ ...node, childType: "adopted" }, context());
  assert.match(svg, /stroke-dasharray="6 4"/);
  assert.match(svg, /tree.reference.types.adopted/);
  assert.match(nodeSvg(node, context()), /tree.reference.types.elsewhere/);
});
