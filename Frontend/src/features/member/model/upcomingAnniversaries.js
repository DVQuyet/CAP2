// Giỗ và sinh nhật sắp tới cho trang chính của thành viên (hàm thuần).
const DAY_MS = 24 * 60 * 60 * 1000;
const PERSON_TYPES = new Set(["birthday", "death_anniversary"]);
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;

const toUtc = (iso) => {
  const match = ISO_DAY.exec(String(iso || ""));
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};
const pad = (value) => String(value).padStart(2, "0");

// Hôm nay theo giờ Việt Nam: lịch của máy chủ tính theo giờ này, thiết bị có thể đang ở múi giờ khác.
export function vietnamToday(now = new Date()) {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// Khoảng ngày cần hỏi lịch: từ hôm nay tới hết `days` ngày sau.
export function upcomingRange(todayIso, days = 30) {
  const end = new Date(toUtc(todayIso) + days * DAY_MS);
  return { from: todayIso, to: `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}` };
}

// Ngày giỗ âm của năm đó: máy chủ trả "16/07/2026" -> hiện "16/7".
function lunarDayMonth(value) {
  const match = /^(\d{1,2})\/(\d{1,2})(?:\/\d{4})?$/.exec(String(value || "").trim());
  return match ? `${Number(match[1])}/${Number(match[2])}` : "";
}

// Chọn giỗ, sinh nhật từ hôm nay trở đi, gần nhất trước; mỗi mục kèm số ngày còn lại.
export function pickUpcoming(events, todayIso, limit = 6) {
  const today = toUtc(todayIso);
  if (today === null) return [];
  return (Array.isArray(events) ? events : [])
    .filter((event) => PERSON_TYPES.has(event?.type) && event.title && toUtc(event.date) !== null)
    .map((event) => {
      const date = String(event.date).slice(0, 10);
      return {
        id: String(event.id ?? `${event.type}-${event.person_id ?? event.title}-${date}`),
        type: event.type,
        title: String(event.title),
        date,
        daysLeft: Math.round((toUtc(date) - today) / DAY_MS),
        lunar: event.type === "death_anniversary" ? lunarDayMonth(event.anniversary_lunar_date) : "",
      };
    })
    .filter((item) => item.daysLeft >= 0)
    .sort((left, right) => left.daysLeft - right.daysLeft || left.title.localeCompare(right.title, "vi"))
    .slice(0, limit);
}
