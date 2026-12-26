// Gói các trang đã vẽ thành một tệp PDF hoặc ZIP (phần vẽ ảnh cần canvas nên không thử ở đây).
import test from "node:test";
import assert from "node:assert/strict";
import { PDF_IMAGE, PT_PER_MM, pdfPageSize } from "../src/features/tree/model/export/pdfWriter.js";
import { pdfBlob, zipBlob } from "../src/features/tree/utils/tree-editor/treeExportPages.js";

const bytesOf = async (blob) => Buffer.from(await blob.arrayBuffer());
const jpeg = (seed) => ({ kind: PDF_IMAGE.JPEG, width: 2, height: 2, data: new Uint8Array([0xff, 0xd8, seed, seed + 1, seed + 2, 0xff, 0xd9]) });
const images = [
  { page: { width: 1123, height: 794, widthMm: 297, heightMm: 210 }, image: jpeg(1) },
  { page: { width: 800, height: 1200 }, image: jpeg(11) },
];
const num = (value) => String(Math.round(value * 1000) / 1000);

test("pdfBlob: one PDF page per image, paper size from the page, title kept", async () => {
  const blob = pdfBlob(images, "Họ Nguyễn");
  assert.equal(blob.type, "application/pdf");
  const bytes = await bytesOf(blob);
  const text = bytes.toString("latin1");
  assert.ok(text.startsWith("%PDF-") && text.endsWith("%%EOF\n"));
  assert.match(text, /\/Type \/Pages \/Count 2 /);
  assert.equal([...text.matchAll(/\/Type \/Page /g)].length, 2);
  images.forEach(({ page, image }) => {
    const size = pdfPageSize(page);
    assert.ok(text.includes(`/MediaBox [0 0 ${num(size.width)} ${num(size.height)}]`));
    assert.notEqual(bytes.indexOf(Buffer.from(image.data)), -1);
  });
  assert.ok(text.includes(`/MediaBox [0 0 ${num(297 * PT_PER_MM)} ${num(210 * PT_PER_MM)}]`));
  // Tiêu đề tiếng Việt: UTF-16BE có BOM.
  const hex = /\/Title <([0-9A-F]+)>/.exec(text)[1];
  assert.equal(new TextDecoder("utf-16be").decode(Buffer.from(hex.slice(4), "hex")), "Họ Nguyễn");
  const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)[1]);
  assert.ok(text.startsWith("xref\n", start));
  assert.throws(() => pdfBlob([], "Họ Nguyễn"));
});

test("zipBlob: every image is stored under the name asked for, bytes untouched", async () => {
  const nameOf = (index) => `tờ-${index + 1}`;
  const blob = zipBlob(images, nameOf);
  assert.equal(blob.type, "application/zip");
  const bytes = await bytesOf(blob);
  assert.equal(bytes.subarray(0, 4).toString("latin1"), "PK\u0003\u0004");
  images.forEach(({ image }, index) => {
    const name = Buffer.from(`${nameOf(index)}.png`, "utf8");
    // Tên có ở đầu tệp con và ở bảng mục lục cuối tệp.
    assert.notEqual(bytes.indexOf(name), -1);
    assert.notEqual(bytes.indexOf(name), bytes.lastIndexOf(name));
    assert.notEqual(bytes.indexOf(Buffer.from(image.data)), -1);
  });
  const end = bytes.subarray(bytes.length - 22);
  assert.equal(end.readUInt32LE(0), 0x06054b50);
  assert.equal(end.readUInt16LE(10), images.length);
});

test("zipBlob: default names put the assembly sheet first, then numbered sheets", async () => {
  const text = (await bytesOf(zipBlob([...images, images[0]]))).toString("latin1");
  ["to-000-so-do-ghep.png", "to-001.png", "to-002.png"].forEach((name) => assert.ok(text.includes(name), name));
  assert.ok(text.indexOf("to-000-so-do-ghep.png") < text.indexOf("to-001.png") && text.indexOf("to-001.png") < text.indexOf("to-002.png"));
});
