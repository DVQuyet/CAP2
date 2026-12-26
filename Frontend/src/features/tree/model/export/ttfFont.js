// Đọc tệp TTF vừa đủ để đo chữ và nhúng vào PDF: mã chữ -> số hiệu nét chữ (cmap dạng 4), bề rộng (hmtx), số đo chung.
// Phông đi kèm (assets/fonts) đã cắt chỉ còn chữ Latinh và tiếng Việt dựng sẵn nên không cần ghép dấu hay xử lý nối chữ.
const WINDOWS_UNICODE = "3.1";

// Chuỗi như trên giấy: dấu tiếng Việt gộp vào chữ, bỏ ký tự điều khiển.
export const printableText = (value) => String(value ?? "").normalize("NFC").replace(/\s+/gu, " ").replace(/\p{Cc}|\p{Cf}/gu, "");

function tableDirectory(view) {
  const tables = {};
  for (let index = 0; index < view.getUint16(4); index += 1) {
    const at = 12 + index * 16;
    const tag = String.fromCharCode(...[0, 1, 2, 3].map((byte) => view.getUint8(at + byte)));
    tables[tag] = view.getUint32(at + 8);
  }
  return tables;
}

function readCmap(view, start) {
  const glyphs = new Map();
  let at = 0;
  for (let index = 0; index < view.getUint16(start + 2); index += 1) {
    const record = start + 4 + index * 8;
    if (`${view.getUint16(record)}.${view.getUint16(record + 2)}` === WINDOWS_UNICODE) at = start + view.getUint32(record + 4);
  }
  if (!at || view.getUint16(at) !== 4) throw new Error("font: cmap format");
  const segments = view.getUint16(at + 6) / 2;
  const [ends, starts, deltas, offsets] = [0, 1, 2, 3].map((part) => at + 14 + part * segments * 2 + (part ? 2 : 0));
  for (let index = 0; index < segments; index += 1) {
    const [end, first, delta, offset] = [ends, starts, deltas, offsets].map((base) => view.getUint16(base + index * 2));
    for (let code = first; code <= end && code < 0xffff; code += 1) {
      const raw = offset ? view.getUint16(offsets + index * 2 + offset + (code - first) * 2) : code;
      const glyph = offset && !raw ? 0 : (raw + delta) & 0xffff;
      if (glyph) glyphs.set(code, glyph);
    }
  }
  return glyphs;
}

// buffer: ArrayBuffer của tệp TTF. width(text, size) cùng đơn vị với size.
export function readFont(buffer) {
  const view = new DataView(buffer);
  const tables = tableDirectory(view);
  const unitsPerEm = view.getUint16(tables.head + 18);
  const metricCount = view.getUint16(tables.hhea + 34);
  const glyphs = readCmap(view, tables.cmap);
  const advance = (glyph) => view.getUint16(tables.hmtx + Math.min(glyph, metricCount - 1) * 4);
  const perMille = (value) => Math.round((value * 1000) / unitsPerEm);
  return {
    bytes: new Uint8Array(buffer),
    glyphs,
    ascent: perMille(view.getInt16(tables.hhea + 4)),
    descent: perMille(view.getInt16(tables.hhea + 6)),
    box: [36, 38, 40, 42].map((offset) => perMille(view.getInt16(tables.head + offset))),
    advance: (glyph) => perMille(advance(glyph)),
    has: (text) => [...text].every((char) => glyphs.has(char.codePointAt(0))),
    width: (text, size) => {
      let total = 0;
      // Chữ ngoài phông (Hán, Nôm…) coi như rộng bằng một ô vuông.
      for (const char of text) total += glyphs.has(char.codePointAt(0)) ? advance(glyphs.get(char.codePointAt(0))) : unitsPerEm;
      return (total * size) / unitsPerEm;
    },
  };
}
