// Bộ ghi PDF, ZIP và phần giãn cây cho đầy trang.
import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync, inflateSync } from "node:zlib";
import { crc32 } from "../src/features/tree/model/export/crc32.js";
import { MAX_GAP_STRETCH, stretchRows } from "../src/features/tree/model/export/fillPage.js";
import { PDF_IMAGE, buildPdf, pdfDate, pdfPageSize, pdfText, rgbaToPredictedRgb } from "../src/features/tree/model/export/pdfWriter.js";
import { buildZip } from "../src/features/tree/model/export/zipWriter.js";

const join = ({ parts, size }) => {
  const bytes = Buffer.concat(parts);
  assert.equal(bytes.length, size);
  return bytes;
};

const jpeg = { kind: PDF_IMAGE.JPEG, width: 2, height: 2, data: new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]) };

test("pdf: xref points at every object and stream lengths match", () => {
  const flate = { kind: PDF_IMAGE.FLATE, width: 4, height: 1, data: new Uint8Array(deflateSync(new Uint8Array(13))) };
  const bytes = join(buildPdf([
    { ...pdfPageSize({ widthMm: 420, heightMm: 297 }), image: jpeg },
    { ...pdfPageSize({ widthMm: 210, heightMm: 297 }), image: flate },
  ], { title: "Họ Nguyễn", date: new Date("2026-12-25T18:00:00Z") }));
  const text = bytes.toString("latin1");
  assert.match(text, /^%PDF-1\.4\n/);
  assert.match(text, /%%EOF\n$/);
  const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)[1]);
  const [, count] = /^xref\n0 (\d+)\n/.exec(text.slice(start));
  const rows = text.slice(start).split("\n").slice(2, 2 + Number(count));
  assert.equal(Number(count), 10);
  assert.equal(rows[0], "0000000000 65535 f ");
  rows.slice(1).forEach((row, index) => {
    assert.match(row, /^\d{10} 00000 n $/);
    assert.ok(text.startsWith(`${index + 1} 0 obj\n`, Number(row.slice(0, 10))), `đối tượng ${index + 1}`);
  });
  const streams = [...text.matchAll(/\/Length (\d+) >>\nstream\n/g)];
  assert.equal(streams.length, 4);
  streams.forEach((match) => assert.ok(text.startsWith("\nendstream", match.index + match[0].length + Number(match[1]))));
  assert.match(text, /\/Count 2/);
  assert.match(text, /\/MediaBox \[0 0 1190\.551 841\.89\]/);
  assert.match(text, /\/MediaBox \[0 0 595\.276 841\.89\]/);
  assert.match(text, /\/DCTDecode/);
  assert.match(text, /\/Predictor 15 \/Colors 3 \/BitsPerComponent 8 \/Columns 4/);
  assert.match(text, /\/PrintScaling \/None/);
  assert.throws(() => buildPdf([]));
});

test("pdf: title keeps Vietnamese, date is Vietnam time, very wide pages stay inside the format limit", () => {
  assert.equal(pdfText("Đỗ (A)"), "<FEFF01101ED700200028004100 29>".replace(" ", ""));
  assert.equal(pdfDate(new Date("2026-12-25T18:00:00Z")), "(D:20261226010000+07'00')");
  assert.deepEqual(pdfPageSize({ width: 960, height: 480 }), { width: 720, height: 360 });
  const wide = pdfPageSize({ width: 57000, height: 1900 });
  assert.equal(wide.width, 14400);
  assert.ok(Math.abs(wide.width / wide.height - 30) < 0.001);
});

test("pdf: predicted rows decode back to the same picture", () => {
  const rgba = Uint8Array.from([10, 20, 30, 255, 40, 50, 60, 255, 5, 250, 30, 255, 41, 50, 0, 255]);
  const rows = inflateSync(deflateSync(rgbaToPredictedRgb(rgba, 2, 2)));
  assert.deepEqual([...rows.subarray(0, 7)], [2, 10, 20, 30, 40, 50, 60]);
  const second = [...rows.subarray(8, 14)].map((value, index) => (value + rows[1 + index]) & 0xff);
  assert.equal(rows[7], 2);
  assert.deepEqual(second, [5, 250, 30, 41, 50, 0]);
});

test("zip: stored files keep name, size and checksum, directory offsets are right", () => {
  const files = [{ name: "to-001.png", data: new Uint8Array([1, 2, 3]) }, { name: "họ.png", data: new Uint8Array([9]) }];
  const bytes = join(buildZip(files, { date: new Date("2026-12-25T18:00:00Z") }));
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), 2);
  let cursor = bytes.readUInt32LE(end + 16);
  files.forEach(({ name, data }) => {
    assert.equal(bytes.readUInt32LE(cursor), 0x02014b50);
    assert.equal(bytes.readUInt32LE(cursor + 16), crc32(data));
    const nameLength = bytes.readUInt16LE(cursor + 28);
    assert.equal(bytes.toString("utf8", cursor + 46, cursor + 46 + nameLength), name);
    const local = bytes.readUInt32LE(cursor + 42);
    assert.equal(bytes.readUInt32LE(local), 0x04034b50);
    const body = local + 30 + nameLength;
    assert.deepEqual([...bytes.subarray(body, body + data.length)], [...data]);
    cursor += 46 + nameLength;
  });
  assert.equal(cursor, end);
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("stretching moves generations apart, keeps cards and keeps lines attached", () => {
  const nodes = [{ id: 1, x: 0, y: 0, width: 240, height: 100 }, { id: 2, x: 0, y: 220, width: 240, height: 100 }, { id: 3, x: 300, y: 440, width: 240, height: 100 }];
  const lines = [{ d: "M 120 100 L 120 220" }, { d: "M 120 320 L 120 364 Q 120 380 136 380 L 420 380 L 420 440" }];
  const result = stretchRows({ nodes, lines, extra: 120 });
  assert.deepEqual(result.nodes.map(({ y, height }) => [y, height]), [[0, 100], [280, 100], [560, 100]]);
  assert.equal(result.lines[0].d, "M 120 100 L 120 280");
  assert.match(result.lines[1].d, /^M 120 380 .* L 420 560$/);
  assert.equal(result.added, 120);
  // Có giới hạn, và một hàng thẻ thì không có gì để giãn.
  assert.equal(stretchRows({ nodes, lines, extra: 99999 }).added, 240 * (MAX_GAP_STRETCH - 1));
  assert.equal(stretchRows({ nodes: nodes.slice(0, 1), lines: [], extra: 500 }).added, 0);
});
