import { apiRequest } from "../../services/api";

// Lịch của dòng họ trong một khoảng ngày (cùng API với trang lịch, đã lọc theo quyền người xem).
export async function fetchCalendarEvents({ from, to }) {
  const data = await apiRequest(`/api/calendar/events?from=${from}&to=${to}`);
  return Array.isArray(data?.events) ? data.events : [];
}
