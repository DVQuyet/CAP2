// Số học trên ngày lịch YYYY-MM-DD. Dùng UTC làm trục ngày đều, không đổi múi giờ của ngày đã có.
const DAY_MS = 86400000;
const isoParts = (iso) => {
    const [year, month, day] = iso.split('-').map(Number);
    return { year, month, day };
};
const isoFromParts = (year, month, day) => new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
const addDays = (iso, days) => {
    const { year, month, day } = isoParts(iso);
    return isoFromParts(year, month, day + days);
};
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY_MS;
const weekday = (iso) => new Date(iso).getUTCDay();

// Giờ không có độ lệch đi kèm thuộc chính ngày ghi trên lịch.
const hasTimeZone = (text) => /(?:Z|GMT|UTC|[+-]\d{2}:?\d{2})$/i.test(text);

module.exports = { isoParts, isoFromParts, addDays, daysBetween, weekday, hasTimeZone };
