// Lặp hằng năm cho sự kiện lịch gắn với một người (giỗ, sinh nhật do người dùng tạo)
// và loại trùng với ngày giỗ/sinh nhật mà lịch tự tính từ hồ sơ gia phả (buildYearlyPersonEvents).
// Hàm thuần, không đụng DB, để test được bằng dữ liệu giả.

const { addDays, daysBetween } = require('../../shared/utils/isoCalendar');

const PERSON_EVENT_TYPES = new Set(['birthday', 'death_anniversary']);

const isoYear = (iso) => Number(String(iso || '').slice(0, 4));

// Cùng tháng/ngày dương ở năm khác; 29/02 gặp năm không nhuận thì lùi về 28/02.
function sameDayInYear(iso, year) {
    const [, month, day] = String(iso).split('-');
    const parsed = new Date(Date.UTC(year, Number(month) - 1, Number(day)));
    if (parsed.getUTCMonth() + 1 !== Number(month)) return `${year}-02-28`;
    return `${year}-${month}-${day}`;
}

// Hai ngày của cùng người + loại là MỘT lần giỗ/sinh nhật khi cách nhau không quá ngần này. Không so theo năm dương:
// giỗ âm lịch có năm dương rơi vào hai lần (đầu tháng 1 và cuối tháng 12). Hai lần liền nhau cách ít nhất 353 ngày.
const SAME_OCCURRENCE_DAYS = 176;
const isSameOccurrence = (a, b) => Math.abs(daysBetween(a, b)) <= SAME_OCCURRENCE_DAYS;

// Khóa loại trùng: người + loại. Chỉ áp dụng cho sự kiện gắn người với loại giỗ/sinh nhật.
function personKey(event) {
    if (!event?.person_id || !PERSON_EVENT_TYPES.has(event.type)) return null;
    return `${event.person_id}|${event.type}`;
}

// Các ngày đã có của từng người + loại.
function occurrenceIndex(events) {
    const dates = new Map();
    const add = (event, date) => {
        const key = personKey(event);
        if (key && date) dates.set(key, [...(dates.get(key) || []), date]);
    };
    events.forEach((event) => add(event, event.event_date));
    return { add, has: (event, date) => (dates.get(personKey(event)) || []).some((known) => isSameOccurrence(known, date)) };
}

// Khoảng cần tính ngày giỗ/sinh nhật tự động để so trùng đúng ở hai mép khoảng xem: xem một tháng phải khớp với xem cả năm.
function autoEventRange({ userEvents, from, to }) {
    if (!userEvents.some(personKey)) return { from, to };
    return { from: addDays(from, -SAME_OCCURRENCE_DAYS), to: addDays(to, SAME_OCCURRENCE_DAYS) };
}

// userEvents: sự kiện lưu trong DB đã qua mapEventRow (có thể gồm cả sự kiện lặp có ngày gốc trước `from`).
// autoEvents: ngày giỗ/sinh nhật tự tính, lấy theo autoEventRange. Trả { userEvents, autoEvents } chỉ gồm những gì nằm trong [from, to].
//  - Sự kiện lặp hằng năm sinh thêm bản cho các năm sau ngày gốc (bản sinh ra không sửa/xóa được, trỏ về source_event_id).
//  - Bản sinh ra bị bỏ nếu lịch tự tính đã có đúng lần đó của người + loại đó.
//  - Ngày tự tính bị bỏ nếu người dùng đã có sự kiện cho lần đó (bản của người dùng thắng).
function applyYearlyRecurrence({ userEvents = [], autoEvents = [], from, to }) {
    const fromYear = isoYear(from);
    const toYear = isoYear(to);
    const inRange = (iso) => iso >= from && iso <= to;

    const autoIndex = occurrenceIndex(autoEvents);
    const userIndex = occurrenceIndex(userEvents);
    const shown = userEvents.filter((event) => inRange(event.event_date));

    const generated = [];
    for (const event of userEvents) {
        if (!event.repeat_yearly || !event.event_date) continue;
        const baseYear = isoYear(event.event_date);
        for (let year = Math.max(fromYear, baseYear + 1); year <= toYear; year += 1) {
            const date = sameDayInYear(event.event_date, year);
            if (!inRange(date)) continue;
            if (autoIndex.has(event, date) || userIndex.has(event, date)) continue;
            userIndex.add(event, date);
            generated.push({
                ...event,
                id: `${event.id}-y${year}`,
                date,
                event_date: date,
                recurring_instance: true,
                source_event_id: event.id,
                can_edit: false,
                can_delete: false,
                reminder_sent_at: null,
                email_sent_at: null,
            });
        }
    }

    const autoShown = autoEvents.filter((event) => inRange(event.event_date) && !userIndex.has(event, event.event_date));
    return { userEvents: [...shown, ...generated], autoEvents: autoShown };
}

module.exports = { applyYearlyRecurrence, autoEventRange, isSameOccurrence, sameDayInYear, PERSON_EVENT_TYPES };
