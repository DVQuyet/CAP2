import test from "node:test";
import assert from "node:assert/strict";
import { escapeXml, textEl } from "../src/features/tree/utils/tree-editor/treeExportPrimitives.js";
import { fitText, genderColor } from "../src/features/tree/utils/tree-editor/treeExportTheme.js";

test("loại ký tự XML không hợp lệ nhưng giữ dấu Việt, emoji, tab và xuống dòng", () => {
  assert.equal(escapeXml("Đinh\u0000\tVăn\u0007\nHòa 🙏\ud800"), "Đinh\tVăn\nHòa 🙏");
  assert.equal(escapeXml(null), "");
});

test("tên và phông chứa ký tự XML không thoát được khỏi thẻ text", () => {
  const svg = textEl(10.123, -9.876, 'Hòa & <Hóa> "Hoa"', {
    family: 'A "B" & C', size: 16, weight: 700, fill: "currentColor",
  });
  assert.match(svg, /x="10\.12" y="-9\.88"/);
  assert.match(svg, /font-family="A &quot;B&quot; &amp; C"/);
  assert.ok(svg.endsWith(">Hòa &amp; &lt;Hóa&gt; &quot;Hoa&quot;</text>"));
  assert.equal((svg.match(/</g) || []).length, 2);
});

test("cắt tên tính cả độ rộng dấu ba chấm và giữ nguyên khi vừa đủ", () => {
  const ctx = { measureText: (value) => ({ width: value.length * 10 }) };
  assert.equal(fitText(ctx, "Đinh", 40), "Đinh");
  assert.equal(fitText(ctx, "Đinh Văn Hòa", 50), "Đinh…");
});

test("chưa rõ giới tính dùng màu riêng của bảng màu xuất ảnh", () => {
  const palette = { male: "male", female: "female", unknown: "unknown" };
  assert.equal(genderColor({ gender: "2" }, palette), palette.female);
  assert.equal(genderColor({ gender: null }, palette), palette.unknown);
});
