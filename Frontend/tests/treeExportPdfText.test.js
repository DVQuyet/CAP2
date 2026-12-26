// PDF chữ thật của bản in gọn: phông, bảng chép chữ, cấu trúc tệp, và lúc nào phải lùi về ảnh.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync, inflateSync } from "node:zlib";
import { buildTextPdf } from "../src/features/tree/model/export/pdfTextWriter.js";
import { createPen, mixColor, opsToPdf, opsToSvg } from "../src/features/tree/model/export/printOps.js";
import { printableText } from "../src/features/tree/model/export/ttfFont.js";
import { pdfText } from "../src/features/tree/model/export/pdfWriter.js";
import { canWriteText, composePrint, drawPrint, printOutline } from "../src/features/tree/utils/tree-editor/treeExportPrint.js";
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
  const pages = pagesOf(sceneOf("random120"), { paper: "a4" });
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

// Đọc tệp như một trình đọc khó tính: bảng xref phải trỏ đúng byte đầu của từng đối tượng.
const objectsOf = (bytes) => {
  const text = bytes.toString("latin1");
  const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)[1]);
  const [head, count] = /^xref\n0 (\d+)\n/.exec(text.slice(start));
  const table = text.slice(start + head.length, start + head.length + Number(count) * 20);
  assert.equal(table.slice(0, 20), "0000000000 65535 f \n");
  const objects = new Map();
  for (let id = 1; id < Number(count); id += 1) {
    const row = table.slice(id * 20, id * 20 + 20);
    assert.match(row, /^\d{10} 00000 n \n$/, `dòng xref ${id}`);
    const offset = Number(row.slice(0, 10));
    assert.ok(text.startsWith(`${id} 0 obj\n<< `, offset), `đối tượng ${id} không nằm ở byte ${offset}`);
    objects.set(id, text.slice(offset, text.indexOf("endobj\n", offset)));
  }
  assert.match(text, new RegExp(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n$`));
  assert.equal([...text.matchAll(/^\d+ 0 obj$/gm)].length, Number(count) - 1);
  return { text, objects };
};
const ref = (body, key) => Number(new RegExp(`/${key} (\\d+) 0 R`).exec(body)?.[1] ?? NaN);
const twoPages = () => {
  const [sheet] = pagesOf(sceneOf("manyWives"), { paper: "a4" });
  return [sheet, sheet];
};
const fixed = { fonts, title: "Họ Nguyễn", date: new Date("2026-12-26T10:00:00Z") };

test("pdf outline: none given, empty or all out of range leaves the file byte for byte the same", async () => {
  const pages = twoPages();
  const plain = joined(await buildTextPdf(pages, fixed));
  assert.ok(!plain.toString("latin1").includes("/Outlines") && !plain.toString("latin1").includes("/PageMode"));
  for (const outline of [[], null, undefined, [{ title: "Lạc", page: 2 }, { title: "Lạc", page: -1 }, { title: "Lạc", page: 0.5 }, { title: "Lạc" }]]) {
    assert.ok(plain.equals(joined(await buildTextPdf(pages, { ...fixed, outline }))));
  }
  // Thêm mục lục chỉ đổi Catalog và nối đối tượng vào cuối: các trang, phông giữ nguyên từng byte.
  const marked = joined(await buildTextPdf(pages, { ...fixed, outline: [{ title: "Khối 1", page: 1 }] }));
  const [before, after] = [objectsOf(plain), objectsOf(marked)];
  assert.equal(after.objects.size, before.objects.size + 2);
  before.objects.forEach((body, id) => { if (id > 1) assert.equal(after.objects.get(id), body, `đối tượng ${id}`); });
});

test("pdf outline: /Outlines links every entry to a real page, xref matches the real byte offsets", async () => {
  const titles = ["1. Nguyễn Văn Tổ (đời 1)", "2. Đặng Thị Ánh Nguyệt (đời 2)", "3. chưa nối với ai trên cây"];
  const outline = [{ title: titles[0], page: 0 }, { title: "ngoài khoảng", page: 2 }, { title: titles[1], page: 1 }, { title: "số âm", page: -1 }, { title: titles[2], page: 1 }];
  const { text, objects } = objectsOf(joined(await buildTextPdf(twoPages(), { ...fixed, outline })));
  const kids = [.../\/Kids \[([^\]]+)\]/.exec(objects.get(2))[1].matchAll(/(\d+) 0 R/g)].map(([, id]) => Number(id));
  assert.equal(kids.length, 2);
  kids.forEach((id) => assert.match(objects.get(id), /\/Type \/Page /));
  assert.equal([...text.matchAll(/\/Type \/Outlines/g)].length, 1);
  assert.match(objects.get(1), /\/PageMode \/UseOutlines/);
  const rootId = ref(objects.get(1), "Outlines");
  const root = objects.get(rootId);
  assert.match(root, /\/Type \/Outlines /);
  assert.match(root, /\/Count 3 /);
  // Đi theo /First rồi /Next tới /Last: đủ 3 mục, đúng thứ tự, mục ngoài khoảng đã bị bỏ.
  const chain = [];
  for (let id = ref(root, "First"); !Number.isNaN(id); id = ref(objects.get(id), "Next")) {
    assert.ok(objects.has(id) && !chain.includes(id), `mục ${id}`);
    chain.push(id);
  }
  assert.equal(chain.length, 3);
  assert.equal(chain.at(-1), ref(root, "Last"));
  assert.equal(objects.size, 3 + 10 + 2 * 2 + 1 + 3);
  chain.forEach((id, index) => {
    const body = objects.get(id);
    assert.equal(ref(body, "Parent"), rootId);
    assert.equal(ref(body, "Prev"), index ? chain[index - 1] : NaN);
    assert.equal(/\/Title (<[0-9A-F]+>)/.exec(body)[1], pdfText(titles[index]));
    assert.equal(Number(/\/Dest \[(\d+) 0 R \/Fit\]/.exec(body)[1]), kids[[0, 1, 1][index]]);
  });
  // Tiêu đề có dấu: UTF-16BE có BOM, đọc lại ra đúng chữ.
  const hex = /\/Title <([0-9A-F]+)>/.exec(objects.get(chain[1]))[1];
  assert.ok(hex.startsWith("FEFF"));
  assert.equal(new TextDecoder("utf-16be").decode(Buffer.from(hex.slice(4), "hex")), titles[1]);
  assert.ok(!text.includes("ngoài khoảng") && !text.includes(pdfText("ngoài khoảng")) && !text.includes(pdfText("số âm")));
});

test("pdf outline: one entry per block in block order, each on the page that shows it", async () => {
  const input = printInput(sceneOf("random500"), { paper: "a3" });
  const print = composePrint(input);
  const pages = drawPrint(print, input);
  const outline = printOutline(print, input.t);
  assert.ok(pages.length === print.count + 1 && print.count > 1);
  assert.deepEqual(outline.map((item) => Number(item.title.split(".")[0])), print.plan.blocks.map((_, index) => index + 1));
  outline.forEach((item, index) => {
    const block = print.plan.blocks.find((one) => one.number === index + 1);
    assert.equal(item.page, block.page + 1);
    // Trang được trỏ tới thật sự vẽ thẻ của người đứng đầu khối.
    if (block.person) {
      assert.ok(item.title.includes(block.person.display_name) && item.title.includes(`đời ${block.person.generation}`), item.title);
      assert.ok(pages[item.page].ops.some((op) => op.type === "text" && op.text === block.person.display_name));
    }
  });
  const { objects } = objectsOf(joined(await buildTextPdf(pages, { ...fixed, outline })));
  assert.match(objects.get(ref(objects.get(1), "Outlines")), new RegExp(`/Count ${print.plan.blocks.length} `));
  // Bản một tờ không có tờ mục lục: khối nằm ngay trang đầu.
  const single = composePrint(printInput(sceneOf("manyWives"), { paper: "a4" }));
  assert.deepEqual(printOutline(single, input.t).map((item) => item.page), single.plan.blocks.map(() => 0));
});
