import { apiRequest } from "../../services/api";

export async function fetchCalendarRange({ from, to }) {
  const data = await apiRequest(`/api/calendar/events?from=${from}&to=${to}`);
  return { events: Array.isArray(data.events) ? data.events : [], clanName: data.clan_name || "", clanId: data.clan_id || null };
}
