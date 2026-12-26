// So khớp khi tìm kiếm: gõ không dấu vẫn ra, kể cả "dinh" với "Đinh" (NFD không tách được chữ đ nên phải đổi riêng).
export function normalizeSearchText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}
