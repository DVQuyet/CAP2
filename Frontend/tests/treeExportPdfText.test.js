// PDF chữ thật của bản in gọn: phông, bảng chép chữ, cấu trúc tệp, và lúc nào phải lùi về ảnh.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync, inflateSync } from "node:zlib";
import { buildTextPdf } from "../src/features/tree/model/export/pdfTextWriter.js";
import { createPen, mixColor, opsToPdf, opsToSvg } from "../src/features/tree/model/export/printOps.js";
import { printableText } from "../src/features/tree/model/export/ttfFont.js";
import { canWriteText, composePrint, drawPrint } from "../src/features/tree/utils/tree-editor/treeExportPrint.js";
import { fonts, printInput, sceneOf } from "./fixtures/printHelpers.js";

const pagesOf = (scene, options) => {
  const input = printInput(scene, options);
  return drawPrint(composePrint(input), input);
};
const joined = ({ parts, size }) => {
  const bytes = Buffer.concat(parts);
  assert.equal(bytes.length, size);
  return bytes;
};

test("font covers every Vietnamese letter and measures it", () => {
  const vowels = "aăâeêioôơuưy";
  const marks = ["", "\u0300", "\u0301", "\u0303", "\u0309", "\u0323"];
  const all = [...vowels].flatMap((letter) => marks.map((mark) => (`${letter}${mark}`).normalize("NFC"))).join("");
  const text = `${all}${all.toUpperCase()}bcdđghklmnpqrstvxĐ 0123456789–…›·()[]:,.`;
  [fonts.regular, fonts.bold].forEach((font) => {
    assert.ok(font.has(text));
    assert.ok(font.width("Nguyễn", 10) > 30 && font.width("Nguyễn", 10) < 45);
    assert.equal(font.width("Nguyễn", 20), font.width("Nguyễn", 10) * 2);
  });
  assert.equal(fonts.regular.has("阮"), false);
  assert.equal(printableText("Nguye\u0302\u0303n\u0000  Văn\n"), "Nguyễn Văn ");
});

test("pdf: xref, fonts and text that copies back with its marks", async () => {
  const pages = pagesOf(sceneOf("manyWives"), { paper: "a4" });
  const bytes = joined(await buildTextPdf(pages, { fonts, title: "Họ Nguyễn", date: new Date("2026-12-26T10:00:00Z") }));
  const text = bytes.toString("latin1");
  const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)[1]);
  const rows = text.slice(start).split("\n").slice(3).filter((row) => / n $/.test(row));
  assert.equal(rows.length, 3 + 10 + pages.length * 2);
  rows.forEach((row, index) => assert.ok(text.startsWith(`${index + 1} 0 obj\n`, Number(row.slice(0, 10)))));
  assert.match(text, /\/MediaBox \[0 0 841\.89 595\.276\]/);
  assert.match(text, /\/Subtype \/CIDFontType2/);
  // Giải mã chữ trong trang bằng chính bảng ToUnicode của tệp.
  const table = new Map([...text.matchAll(/^<([0-9A-F]{4})> <([0-9A-F]{4})>$/gm)].map(([, glyph, code]) => [parseInt(glyph, 16), String.fromCharCode(parseInt(code, 16))]));
  const shown = [...text.matchAll(/<([0-9a-f]+)> Tj/g)].map(([, hex]) => hex.match(/.{4}/g).map((glyph) => table.get(parseInt(glyph, 16))).join(""));
  assert.ok(shown.includes("HỌ NGUYỄN") && shown.includes("Người 1") && shown.includes("vợ 3, đã ly hôn"), shown.slice(0, 8).join("|"));
});

test("pdf: compressed streams hold the same drawing and are smaller", async () => {
  const pages = pagesOf(sceneOf("random120"), { layout: "list", paper: "a4" });
  const plain = joined(await buildTextPdf(pages, { fonts }));
  const packed = joined(await buildTextPdf(pages, { fonts, deflate: (bytes) => new Uint8Array(deflateSync(bytes)) }));
  assert.ok(packed.length < plain.length * 0.6);
  const text = packed.toString("latin1");
  const streams = [...text.matchAll(/\/Length (\d+) >>\nstream\n/g)].map((match) => inflateSync(packed.subarray(match.index + match[0].length, match.index + match[0].length + Number(match[1]))).toString("latin1"));
  assert.ok(streams.at(-1).includes(opsToPdf(pages.at(-1).ops.slice(-1), fonts, 100).split("\n")[1]));
  await assert.rejects(buildTextPdf([]));
});

test("ops: svg escapes names, both outputs place shapes the same way", () => {
  const ops = [];
  const pen = createPen(ops, { x: 10, y: 20, scale: 2 });
  pen.rect({ x: 1, y: 1, width: 5, height: 5, radius: 1, fill: mixColor("#000000", "#ffffff", 0.5), stroke: "#ff0000" });
  pen.lines([[[0, 0], [3, 0], [3, 4]]], { stroke: "#0000ff", dash: [2, 1] });
  pen.text(0, 5, "A <b> & \"c\"", { size: 6, fill: "#102030", anchor: "end" });
  const svg = opsToSvg(ops, "\"X\", serif");
  assert.match(svg, /<rect x="12" y="22" width="10" height="10" rx="2" fill="#808080" stroke="#ff0000" stroke-width="2"/);
  assert.match(svg, /d="M10 20L16 20L16 28"/);
  assert.match(svg, /A &lt;b&gt; &amp; &quot;c&quot;/);
  const pdf = opsToPdf(ops, fonts, 100);
  assert.match(pdf, /^0\.75 0 0 -0\.75 0 100 cm/);
  assert.match(pdf, /10 20 m\n16 20 l\n16 28 l\nS/);
  assert.match(pdf, /1 0 0 -1 -?[\d.]+ 30 Tm/);
});

test("names outside the font send the PDF to image pages instead of printing blanks", () => {
  const scene = sceneOf("straightLine");
  assert.equal(canWriteText(pagesOf(scene, {}), fonts), true);
  const people = scene.people.map((person, index) => (index ? person : { ...person, display_name: "阮文祖 Nguyễn Văn Tổ" }));
  const pages = pagesOf({ ...scene, people }, {});
  assert.equal(canWriteText(pages, fonts), false);
  assert.match(opsToSvg(pages.at(-1).ops, fonts.family), /阮文祖/);
  assert.equal(canWriteText(pagesOf(scene, {}), { ...fonts, regular: null }), false);
});

test("options: title, legend and background can be switched off, dark theme prints on light paper", () => {
  const texts = (options, extra) => {
    const input = printInput(sceneOf("adoptiveAndStep"), options, extra);
    const [page] = drawPrint(composePrint(input), input);
    return { texts: page.ops.filter((op) => op.type === "text").map((op) => op.text), paper: page.ops[0].fill };
  };
  const full = texts({ paper: "a2" });
  assert.ok(full.texts.includes("HỌ NGUYỄN") && full.texts.includes("Con nuôi, thừa tự") && full.texts.includes("Con riêng"));
  const bare = texts({ paper: "a2", includeTitle: false, includeFooter: false, includeBackground: false });
  assert.ok(!bare.texts.includes("HỌ NGUYỄN") && !bare.texts.includes("Nam"));
  assert.equal(bare.paper, "#ffffff");
  assert.equal(texts({ paper: "a2" }, { treeStyle: { theme: "dark" } }).paper, "#f5f7fa");
});
