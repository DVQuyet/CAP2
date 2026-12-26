// Bộ lọc của trang Sổ gia phả đọc từ URL. Hàm thuần để kiểm thử.

// ?root_id=<id> do hộp xuất cây gửi sang. Chỉ nhận id có trong danh sách gốc nhánh của trang (người có con);
// thiếu, sai dạng hoặc không thuộc danh sách thì trả "" (toàn bộ dòng họ), không báo lỗi.
export function rootIdFromSearch(search, roots = []) {
  const raw = new URLSearchParams(search || "").get("root_id");
  if (!raw || !/^\d{1,15}$/.test(raw)) return "";
  const id = Number(raw);
  return (Array.isArray(roots) ? roots : []).some((option) => Number(option?.id) === id) ? String(id) : "";
}
