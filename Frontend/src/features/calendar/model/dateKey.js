// Ngày trên lịch dạng "YYYY-MM-DD", theo giờ của trình duyệt.

export function pad2(v) {
  return String(v).padStart(2, "0");
}

export function toDateKey(date) {
  if (!date) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
