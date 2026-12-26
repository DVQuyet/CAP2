// Bộ ghi PDF có chữ thật (tìm, chọn, chép được) và nét vẽ vector, nhúng hai phông Noto Sans đã cắt gọn. Hàm thuần.
import { PT_PER_MM, createPdfWriter, pdfDate, pdfText } from "./pdfWriter.js";
import { opsToPdf } from "./printOps.js";

const FONT_NAMES = { regular: "NotoSansPrint-Regular", bold: "NotoSansPrint-Bold" };
const OBJECTS_PER_FONT = 5;
const CHUNK = 100; // số dòng tối đa của một khối bfchar
const hex4 = (value) => value.toString(16).toUpperCase().padStart(4, "0");
const num = (value) => String(Math.round(value * 1000) / 1000);
const bytesOf = (text) => new TextEncoder().encode(text);

// Bảng nét chữ -> mã chữ: nhờ nó mà chép chữ từ PDF ra đúng dấu.
function toUnicode(font) {
  const rows = [...new Map([...font.glyphs].map(([code, glyph]) => [glyph, code]).reverse())].map(([glyph, code]) => `<${hex4(glyph)}> <${hex4(code)}>`);
  const blocks = [];
  for (let index = 0; index < rows.length; index += CHUNK) {
    const part = rows.slice(index, index + CHUNK);
    blocks.push(`${part.length} beginbfchar\n${part.join("\n")}\nendbfchar`);
  }
  return `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${blocks.join("\n")}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
}

async function writeFont(writer, id, font, name, stream) {
  const glyphs = [...new Set(font.glyphs.values())].sort((a, b) => a - b);
  writer.object(id, `/Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${id + 1} 0 R] /ToUnicode ${id + 4} 0 R`);
  writer.object(id + 1, `/Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /CIDToGIDMap /Identity /FontDescriptor ${id + 2} 0 R /DW 600 /W [${glyphs.map((glyph) => `${glyph} [${font.advance(glyph)}]`).join(" ")}]`);
  writer.object(id + 2, `/Type /FontDescriptor /FontName /${name} /Flags 4 /FontBBox [${font.box.join(" ")}] /ItalicAngle 0 /Ascent ${font.ascent} /Descent ${font.descent} /CapHeight 714 /StemV ${name.endsWith("Bold") ? 140 : 80} /FontFile2 ${id + 3} 0 R`);
  await stream(id + 3, font.bytes, `/Length1 ${font.bytes.length} `);
  await stream(id + 4, bytesOf(toUnicode(font)));
}

// Mục lục bấm được (bookmark): một đối tượng /Outlines rồi mỗi mục một đối tượng, nối nhau bằng /Prev, /Next.
// items: [{ title, pageId }] đã lọc; firstId: id của đối tượng /Outlines, mục thứ i có id firstId + 1 + i.
function writeOutline(writer, firstId, items) {
  writer.object(firstId, `/Type /Outlines /First ${firstId + 1} 0 R /Last ${firstId + items.length} 0 R /Count ${items.length}`);
  items.forEach(({ title, pageId }, index) => {
    const id = firstId + 1 + index;
    const prev = index ? ` /Prev ${id - 1} 0 R` : "";
    const next = index < items.length - 1 ? ` /Next ${id + 1} 0 R` : "";
    writer.object(id, `/Title ${pdfText(title)} /Parent ${firstId} 0 R${prev}${next} /Dest [${pageId} 0 R /Fit]`);
  });
}

// pages: [{ page: { widthMm, heightMm }, ops }]; fonts: { regular, bold } từ readFont.
// deflate(bytes) -> bytes nén zlib, null = không nén. Trả { parts, size } như buildPdf.
// outline: [{ title, page }] với page là chỉ số trang từ 0; mục trỏ ra ngoài số trang bị bỏ. Không có mục nào thì tệp không đổi.
export async function buildTextPdf(pages, { fonts, title = "", date = new Date(), deflate = null, onPage, outline = [] } = {}) {
  if (!pages.length) throw new Error("pdf: no pages");
  const writer = createPdfWriter();
  const stream = async (id, bytes, body = "") => writer.object(id, `${body}${deflate ? "/Filter /FlateDecode" : ""}`, deflate ? await deflate(bytes) : bytes);
  const fontIds = [4, 4 + OBJECTS_PER_FONT];
  const firstPage = 4 + OBJECTS_PER_FONT * 2;
  const outlineId = firstPage + pages.length * 2;
  const marks = (outline || []).filter((item) => Number.isInteger(item?.page) && item.page >= 0 && item.page < pages.length)
    .map((item) => ({ title: item.title, pageId: firstPage + item.page * 2 }));
  writer.push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  writer.object(1, `/Type /Catalog /Pages 2 0 R /Lang (vi) /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >>${marks.length ? ` /Outlines ${outlineId} 0 R /PageMode /UseOutlines` : ""}`);
  writer.object(2, `/Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${firstPage + index * 2} 0 R`).join(" ")}]`);
  writer.object(3, `/Title ${pdfText(title)} /Creator ${pdfText("Gia Phả Việt")} /CreationDate ${pdfDate(date)}`);
  await writeFont(writer, fontIds[0], fonts.regular, FONT_NAMES.regular, stream);
  await writeFont(writer, fontIds[1], fonts.bold, FONT_NAMES.bold, stream);
  for (let index = 0; index < pages.length; index += 1) {
    const { page, ops } = pages[index];
    await onPage?.(index);
    const id = firstPage + index * 2;
    const [width, height] = [page.widthMm * PT_PER_MM, page.heightMm * PT_PER_MM];
    writer.object(id, `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(width)} ${num(height)}] /Resources << /Font << /F1 ${fontIds[0]} 0 R /F2 ${fontIds[1]} 0 R >> >> /Contents ${id + 1} 0 R`);
    await stream(id + 1, bytesOf(opsToPdf(ops, fonts, height)));
  }
  if (marks.length) writeOutline(writer, outlineId, marks);
  return writer.finish("/Root 1 0 R /Info 3 0 R");
}
