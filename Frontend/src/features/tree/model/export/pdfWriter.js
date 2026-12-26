// Bộ ghi PDF tối giản: mỗi trang là một ảnh phủ kín tờ giấy. Hàm thuần, không dùng thư viện.
// Chữ trong trang là ảnh nên không chọn hay tìm được; đổi lại tên tiếng Việt luôn đúng dấu mà không phải nhúng font vào PDF.
export const PT_PER_MM = 72 / 25.4;
// Cạnh trang tối đa mà Acrobat nhận (200 inch).
const MAX_PAGE_PT = 14400;

export const PDF_IMAGE = { JPEG: "jpeg", FLATE: "flate" };
const FILTERS = {
  // Dữ liệu JPEG đặt nguyên vào PDF.
  jpeg: () => "/Filter /DCTDecode",
  // Điểm ảnh RGB có bộ lọc dòng của PNG, nén zlib.
  flate: (image) => `/Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${image.width} >>`,
};

const num = (value) => String(Math.round(value * 1000) / 1000);
const pad = (value, length) => String(value).padStart(length, "0");
const latin1 = (text) => Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);

// Chuỗi văn bản của PDF dạng UTF-16BE để giữ dấu tiếng Việt.
export function pdfText(value) {
  let hex = "FEFF";
  const text = String(value ?? "");
  for (let index = 0; index < text.length; index += 1) hex += pad(text.charCodeAt(index).toString(16).toUpperCase(), 4);
  return `<${hex}>`;
}

// D:YYYYMMDDHHmmSS+07'00' theo giờ Việt Nam.
export function pdfDate(date) {
  const local = new Date(date.getTime() + 7 * 3600 * 1000).toISOString();
  return `(D:${local.slice(0, 19).replace(/[-:T]/g, "")}+07'00')`;
}

// Cỡ trang tính bằng point. Có mm thì đúng khổ giấy; trang vừa cây tính 96 px = 1 inch và thu lại nếu vượt giới hạn PDF.
export function pdfPageSize({ width, height, widthMm, heightMm }) {
  if (widthMm && heightMm) return { width: widthMm * PT_PER_MM, height: heightMm * PT_PER_MM };
  const scale = Math.min(0.75, MAX_PAGE_PT / Math.max(width, height));
  return { width: width * scale, height: height * scale };
}

export function createPdfWriter() {
  const parts = [];
  const offsets = [];
  let size = 0;
  const push = (chunk) => {
    const bytes = typeof chunk === "string" ? latin1(chunk) : chunk;
    parts.push(bytes);
    size += bytes.length;
  };
  return {
    push,
    object(id, body, stream) {
      offsets[id] = size;
      push(`${id} 0 obj\n`);
      if (!stream) push(`<< ${body} >>\n`);
      else {
        push(`<< ${body} /Length ${stream.length} >>\nstream\n`);
        push(stream);
        push("\nendstream\n");
      }
      push("endobj\n");
    },
    finish(trailer) {
      const start = size;
      const count = offsets.length;
      // Mỗi dòng của bảng xref phải dài đúng 20 byte.
      push(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${pad(offset, 10)} 00000 n \n`).join("")}`);
      push(`trailer\n<< /Size ${count} ${trailer} >>\nstartxref\n${start}\n%%EOF\n`);
      return { parts, size };
    },
  };
}

// pages: [{ width, height (point), image: { kind, width, height, data: Uint8Array } }].
// Trả { parts, size }: các mảnh Uint8Array theo thứ tự, đưa thẳng vào Blob nên không phải sao chép ảnh thêm lần nữa.
export function buildPdf(pages, { title = "", date = new Date() } = {}) {
  if (!pages.length) throw new Error("pdf: no pages");
  const writer = createPdfWriter();
  const pageId = (index) => 4 + index * 3;
  writer.push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  // PrintScaling None: hộp thoại in mặc định "cỡ thật", không tự thu nhỏ làm lệch mép ghép.
  writer.object(1, "/Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >>");
  writer.object(2, `/Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${pageId(index)} 0 R`).join(" ")}]`);
  writer.object(3, `/Title ${pdfText(title)} /Creator ${pdfText("Gia Phả Việt")} /CreationDate ${pdfDate(date)}`);
  pages.forEach(({ width, height, image }, index) => {
    const id = pageId(index);
    writer.object(id, `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(width)} ${num(height)}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R`);
    writer.object(id + 1, "", latin1(`q ${num(width)} 0 0 ${num(height)} 0 0 cm /Im0 Do Q`));
    writer.object(id + 2, `/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 ${FILTERS[image.kind](image)}`, image.data);
  });
  return writer.finish("/Root 1 0 R /Info 3 0 R");
}

// Điểm ảnh RGBA -> dòng RGB có bộ lọc PNG "Up" (hiệu với dòng trên): nền phẳng thành số 0 nên nén rất gọn.
export function rgbaToPredictedRgb(rgba, width, height) {
  const out = new Uint8Array((width * 3 + 1) * height);
  const rowSize = width * 4;
  let target = 0;
  for (let row = 0; row < height; row += 1) {
    out[target] = 2;
    target += 1;
    let source = row * rowSize;
    for (let column = 0; column < width; column += 1, source += 4, target += 3) {
      const above = source - rowSize;
      out[target] = rgba[source] - (row ? rgba[above] : 0);
      out[target + 1] = rgba[source + 1] - (row ? rgba[above + 1] : 0);
      out[target + 2] = rgba[source + 2] - (row ? rgba[above + 2] : 0);
    }
  }
  return out;
}
