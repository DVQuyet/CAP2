import { apiRequest } from "../../services/api";

export async function fetchCalendarRange({ from, to }) {
  const data = await apiRequest(`/api/calendar/events?from=${from}&to=${to}`);
  return { events: Array.isArray(data.events) ? data.events : [], clanName: data.clan_name || "", clanId: data.clan_id || null };
}

// Sự kiện chung do thành viên gửi, đang chờ quản lý duyệt (chỉ quản lý, quản trị gọi được).
export async function fetchPendingEvents() {
  const data = await apiRequest("/api/calendar/events/pending");
  return Array.isArray(data.events) ? data.events : [];
}

export function reviewPendingEvent(id, approve, reason = "") {
  return apiRequest(`/api/calendar/events/${id}/${approve ? "approve" : "reject"}`, {
    method: "POST",
    body: JSON.stringify(approve ? {} : { reason }),
  });
}
