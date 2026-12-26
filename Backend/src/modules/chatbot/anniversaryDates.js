const { daysBetween } = require('../../shared/utils/isoCalendar');
const { vietnamToday } = require('../../shared/utils/vietnamDate');
// Ngày giỗ âm lịch của một người, lần giỗ sắp tới (dương lịch) và câu trả lời ngày giỗ / còn bao nhiêu ngày.
// Chuyển nguyên văn từ chatbotController.js để handler lên kế hoạch giỗ dùng chung; đổi âm/dương qua calendar.controller như cũ.
const relationshipEngine = require('./relationshipEngine');
const { formatDateVN, dateParts } = require('./chatbotFormat');
const { parseLunarMonthDay, nextAnniversary, shiftNote } = require('../calendar/lunarAnniversary');

// Ngày giỗ (âm lịch) của một người: ngày giỗ ghi sẵn, hoặc đổi từ ngày mất dương lịch chính xác.
function anniversaryOf(person) {
    const calendar = require('../calendar/calendar.controller');
    const stored = parseLunarMonthDay(person.death_anniversary_lunar);
    if (stored) return { ...stored, source: 'recorded' };
    const parts = dateParts(person.death_date);
    if (!parts || (person.death_date_precision && person.death_date_precision !== 'exact')) return null;
    const lunar = calendar.solarIsoToLunar(`${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`);
    return lunar ? { month: lunar.month, day: lunar.day, source: 'death_date' } : null;
}

// Lần giỗ sắp tới tính từ hôm nay: { iso, day, month, lunarYear, shiftedFromDay } hoặc null.
// Tháng thiếu (mất ngày 30) và tháng nhuận xử lý ở calendar/lunarAnniversary.js, giống lịch.
function nextAnniversaryOf({ month, day }, now = new Date()) {
    return nextAnniversary({ day, month }, vietnamToday(now));
}

// Lần giỗ sắp tới (dương lịch, ISO) tính từ hôm nay.
function nextAnniversarySolar(anniversary, now = new Date()) {
    return nextAnniversaryOf(anniversary, now)?.iso || null;
}

// Số ngày từ hôm nay (theo ngày, giờ Việt Nam) đến ngày ISO "YYYY-MM-DD".
function daysUntil(iso, now = new Date()) {
    return daysBetween(vietnamToday(now), iso);
}

// "Năm nay" / "năm sau" (dương lịch): lần giỗ rơi trong năm đó, khi nó khác lần giỗ sắp tới. Rỗng nếu trùng.
function askedYearNote(anniversary, next, year, now) {
    if (!year) return '';
    const asked = Number(vietnamToday(now).slice(0, 4)) + (year === 'next' ? 1 : 0);
    const found = nextAnniversary(anniversary, `${asked}-01-01`)?.iso;
    if (!found || found === next || Number(found.slice(0, 4)) !== asked) return '';
    return year === 'next' ? ` Năm sau (${asked}) rơi vào ${formatDateVN(found)} dương lịch.` : ` Giỗ năm nay đã qua: ${formatDateVN(found)} dương lịch.`;
}

// options.countdown: câu "Giỗ ông nội còn bao nhiêu ngày nữa?" (intents/anniversaryCountdown.js) -> đếm số ngày.
// options.now: "hôm nay" (test truyền ngày cố định).
function anniversaryAnswerFor(person, { countdown = false, year = null, now = new Date() } = {}) {
    const name = relationshipEngine.personName(person);
    if (Number(person.is_living) === 1) return `${name} còn sống nên chưa có ngày giỗ.`;
    const anniversary = anniversaryOf(person);
    if (!anniversary) return `Gia phả chưa ghi ngày mất hoặc ngày giỗ của ${name}.`;
    const upcoming = nextAnniversaryOf(anniversary, now);
    const next = upcoming?.iso || null;
    const lunar = `ngày ${anniversary.day}/${anniversary.month} âm lịch`;
    const shifted = shiftNote(upcoming) ? ` ${shiftNote(upcoming)}` : '';
    if (countdown && next) {
        const days = daysUntil(next, now);
        if (days === 0) return `Hôm nay (${formatDateVN(next)}) là ngày giỗ của ${name} (${lunar}).${shifted}`;
        return `Còn ${days} ngày nữa đến giỗ ${name}: ${lunar}, lần tới rơi vào ${formatDateVN(next)} dương lịch.${shifted}`;
    }
    return `Ngày giỗ của ${name} là ${lunar}${next ? `; lần tới rơi vào ${formatDateVN(next)} dương lịch` : ''}.${shifted}${askedYearNote(anniversary, next, year, now)}`;
}

module.exports = { parseLunarMonthDay, anniversaryOf, nextAnniversaryOf, nextAnniversarySolar, daysUntil, anniversaryAnswerFor };
