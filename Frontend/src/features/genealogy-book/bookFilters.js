// Bộ lọc của trang Sổ gia phả đọc từ URL. Hàm thuần để kiểm thử.

// ?root_id=<id> do hộp xuất cây gửi sang. Chỉ nhận id có trong danh sách gốc nhánh của trang (người có con);
// thiếu, sai dạng hoặc không thuộc danh sách thì trả "" (toàn bộ dòng họ), không báo lỗi.
export function rootIdFromSearch(search, roots = []) {
  const raw = new URLSearchParams(search || "").get("root_id");
  if (!raw || !/^\d{1,15}$/.test(raw)) return "";
  const id = Number(raw);
  return (Array.isArray(roots) ? roots : []).some((option) => Number(option?.id) === id) ? String(id) : "";
}

// Cùng giới hạn với máy chủ (bookPdf.model.js: MAX_GENERATION).
export const MAX_GENERATION = 999;

function parseGeneration(text) {
  const value = String(text ?? "").trim();
  if (!value) return { value: null };
  if (!/^\d{1,3}$/.test(value) || Number(value) < 1 || Number(value) > MAX_GENERATION) return { invalid: true };
  return { value: Number(value) };
}

// Hai ô "Từ đời / Đến đời": để trống là không giới hạn đầu đó. Trả { from, to, error }, error là "" | "invalid" | "order".
// Có lỗi thì from/to đều null: bản xem trước không lọc theo đời, và trang không gửi yêu cầu tải PDF.
export function parseGenerationRange(fromText, toText) {
  const from = parseGeneration(fromText);
  const to = parseGeneration(toText);
  if (from.invalid || to.invalid) return { from: null, to: null, error: "invalid" };
  if (from.value && to.value && from.value > to.value) return { from: null, to: null, error: "order" };
  return { from: from.value, to: to.value, error: "" };
}
