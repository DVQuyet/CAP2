// Lần nhắc kế tiếp của sự kiện lặp hằng năm. Hàm thuần, không đụng DB.
// Không cần cột mới: "đã nhắc lần này" nghĩa là reminder_sent_at nằm trong khoảng nhắc của lần lặp đang xét.
const { sameDayInYear } = require('./calendarRecurrence');
const { toIsoDate } = require('./lunarConversion');

// Hai ngày giỗ âm liền nhau cách ít nhất 354 ngày; nhắc sớm hơn mức này thì khoảng nhắc hai năm chồng lên nhau.
const MAX_YEARLY_REMINDER_DAYS = 352;

const addDays = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

// autoDates: ngày giỗ/sinh nhật tự tính của đúng người + loại (nếu có), được ưu tiên như khi hiện trên lịch.
function nextOccurrence(event, today, autoDates = []) {
    const base = toIsoDate(event.event_date);
    const earliest = addDays(today, -1);
    const auto = autoDates.filter((date) => date >= earliest && date.slice(0, 4) > base.slice(0, 4)).sort()[0];
    if (auto) return auto;
    const year = Number(earliest.slice(0, 4));
    const date = sameDayInYear(base, year);
    return date >= earliest ? date : sameDayInYear(base, year + 1);
}

// Trả ngày bắt đầu khoảng nhắc nếu lần này đến hạn mà chưa nhắc, ngược lại null.
function dueWindowStart({ occurrence, reminderDays, today, sentOn }) {
    const start = addDays(occurrence, -Math.min(Number(reminderDays) || 0, MAX_YEARLY_REMINDER_DAYS));
    if (today < start || (sentOn && sentOn >= start)) return null;
    return start;
}

module.exports = { addDays, nextOccurrence, dueWindowStart };
