// Ngày giỗ âm lịch của một người, lần giỗ sắp tới (dương lịch) và câu trả lời ngày giỗ / còn bao nhiêu ngày.
// Chuyển nguyên văn từ chatbotController.js để handler lên kế hoạch giỗ dùng chung; đổi âm/dương qua calendar.controller như cũ.
const relationshipEngine = require('./relationshipEngine');
const { formatDateVN, dateParts } = require('./chatbotFormat');
const { nextAnniversary, shiftNote } = require('../calendar/lunarAnniversary');

// "03-10" -> { month: 3, day: 10 }
function parseLunarMonthDay(value) {
    const match = String(value || '').match(/^(\d{1,2})-(\d{1,2})$/);
    return match ? { month: Number(match[1]), day: Number(match[2]) } : null;
}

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
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return nextAnniversary({ day, month }, today);
}

// Lần giỗ sắp tới (dương lịch, ISO) tính từ hôm nay.
function nextAnniversarySolar(anniversary, now = new Date()) {
    return nextAnniversaryOf(anniversary, now)?.iso || null;
}

// Số ngày từ hôm nay (theo ngày, giờ địa phương) đến ngày ISO "YYYY-MM-DD".
function daysUntil(iso, now = new Date()) {
    const [year, month, day] = String(iso).split('-').map(Number);
    const target = Date.UTC(year, month - 1, day);
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target - today) / 86400000);
}

// options.countdown: câu "Giỗ ông nội còn bao nhiêu ngày nữa?" (intents/anniversaryCountdown.js) -> đếm số ngày.
// options.now: "hôm nay" (test truyền ngày cố định).
function anniversaryAnswerFor(person, { countdown = false, now = new Date() } = {}) {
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
    return `Ngày giỗ của ${name} là ${lunar}${next ? `; lần tới rơi vào ${formatDateVN(next)} dương lịch` : ''}.${shifted}`;
}

module.exports = { parseLunarMonthDay, anniversaryOf, nextAnniversaryOf, nextAnniversarySolar, daysUntil, anniversaryAnswerFor };
