// Ngày trên lịch dạng "YYYY-MM-DD", theo giờ của trình duyệt.
import { parseDateParts } from "../../../shared/utils/dateFormat.js";

export function pad2(v) {
  return String(v).padStart(2, "0");
}

export function toDateKey(date) {
  if (!date) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

// new Date("2026-12-26") là nửa đêm UTC nên ở múi giờ âm thành ngày 25: phải ghép từ năm, tháng, ngày. Sai dạng thì trả null.
export function fromDateKey(value) {
  return parseDateParts(value)?.date || null;
}
