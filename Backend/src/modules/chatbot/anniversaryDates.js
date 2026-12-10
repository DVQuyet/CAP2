// Ngày giỗ của một người: ngày âm lịch (ghi sẵn hoặc đổi từ ngày mất) và lần giỗ tới theo dương lịch.
// Chuyển nguyên văn từ chatbotController.js. Hàm thuần trừ phần đổi lịch dùng calendar.controller.
const relationshipEngine = require('./relationshipEngine');
const { formatDateVN, dateParts } = require('./chatbotFormat');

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

// Lần giỗ sắp tới (dương lịch) tính từ hôm nay.
function nextAnniversarySolar({ month, day }, now = new Date()) {
    const calendar = require('../calendar/calendar.controller');
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    for (const year of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
        const iso = calendar.convertLunar2SolarDate(day, month, year);
        if (iso && iso >= today) return iso;
    }
    return null;
}

function anniversaryAnswerFor(person) {
    const name = relationshipEngine.personName(person);
    if (Number(person.is_living) === 1) return `${name} còn sống nên chưa có ngày giỗ.`;
    const anniversary = anniversaryOf(person);
    if (!anniversary) return `Gia phả chưa ghi ngày mất hoặc ngày giỗ của ${name}.`;
    const next = nextAnniversarySolar(anniversary);
    return `Ngày giỗ của ${name} là ngày ${anniversary.day}/${anniversary.month} âm lịch${next ? `; lần tới rơi vào ${formatDateVN(next)} dương lịch` : ''}.`;
}

module.exports = { parseLunarMonthDay, anniversaryOf, nextAnniversarySolar, anniversaryAnswerFor };
