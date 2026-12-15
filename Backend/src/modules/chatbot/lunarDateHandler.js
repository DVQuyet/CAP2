// Đổi ngày âm / dương (intents/lunarDate.js) bằng lịch âm sẵn có của calendar.controller. Câu về một người chỉ đọc
// ngày sinh ghi trong gia phả của đúng dòng họ; không gọi LLM.
const relationshipEngine = require('./relationshipEngine');
const { formatDateVN, dateParts, isoDate } = require('./chatbotFormat');
const { daysUntil } = require('./anniversaryDates');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

const calendar = () => require('../calendar/calendar.controller');
const pad = (value) => String(value).padStart(2, '0');

// "Hôm nay" theo giờ Việt Nam, kể cả khi máy chủ chạy giờ UTC.
const vietnamToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const addDays = (iso, days) => {
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

const lunarText = (lunar) => `ngày ${lunar.day}/${lunar.month}${lunar.leap ? ' (tháng nhuận)' : ''} âm lịch năm ${lunar.year}`;

// Ngày dương của một ngày âm; null khi tháng đó không có ngày ấy (tháng thiếu không có ngày 30).
function solarOf(day, month, year) {
    const iso = calendar().convertLunar2SolarDate(day, month, year, 0, 7);
    const back = iso ? calendar().solarIsoToLunar(iso) : null;
    return back && back.day === day && back.month === month ? iso : null;
}

const untilText = (days) => (days > 0 ? `, còn ${days} ngày nữa` : days === 0 ? ', chính là hôm nay' : ' (đã qua)');

function describeCalendar(entities, now = new Date()) {
    const todayIso = vietnamToday(now);
    const today = new Date(`${todayIso}T12:00:00`);
    const thisLunarYear = calendar().solarIsoToLunar(todayIso).year;
    if (entities.mode === 'today') {
        const iso = addDays(todayIso, entities.offset || 0);
        const label = entities.offset === 1 ? 'Ngày mai' : entities.offset === -1 ? 'Hôm qua' : 'Hôm nay';
        return `${label} ${formatDateVN(iso)} dương lịch là ${lunarText(calendar().solarIsoToLunar(iso))}.`;
    }
    if (entities.mode === 'tet') {
        const iso = [thisLunarYear, thisLunarYear + 1].map((year) => solarOf(1, 1, year)).find((item) => item && item >= todayIso);
        return `Tết Nguyên đán tới (mùng 1 tháng Giêng) rơi vào ${formatDateVN(iso)} dương lịch${untilText(daysUntil(iso, today))}.`;
    }
    if (entities.mode === 'to_lunar') {
        const year = entities.year || Number(todayIso.slice(0, 4));
        const iso = `${year}-${pad(entities.month)}-${pad(entities.day)}`;
        if (isoDate(iso) !== iso || addDays(iso, 0) !== iso) return `Không có ngày ${entities.day}/${entities.month}/${year} dương lịch.`;
        return `Ngày ${formatDateVN(iso)} dương lịch là ${lunarText(calendar().solarIsoToLunar(iso))}.`;
    }
    const year = typeof entities.year === 'number' ? entities.year : thisLunarYear + (entities.year === 'next' ? 1 : 0);
    const iso = solarOf(entities.day, entities.month, year);
    const asked = `ngày ${entities.day}/${entities.month} âm lịch năm ${year}`;
    if (!iso) return `Không có ${asked} (tháng đó là tháng thiếu).`;
    return `Theo lịch âm, ${asked} là ${formatDateVN(iso)} dương lịch${untilText(daysUntil(iso, today))}.`;
}

// Hàm thuần (trừ lịch âm): ngày sinh âm lịch của một người theo ngày sinh dương ghi trong gia phả.
function describeLunarBirth(person) {
    const name = relationshipEngine.personName(person);
    const precision = person.birth_date_precision || 'exact';
    const parts = precision === 'unknown' ? null : dateParts(person.birth_date);
    if (!parts) return `Gia phả chưa ghi ngày sinh của ${name}.`;
    if (precision !== 'exact') return `Gia phả chỉ ghi năm hoặc tháng sinh của ${name} (${parts.year}) nên chưa đổi được sang ngày âm lịch.`;
    const lunar = calendar().solarIsoToLunar(isoDate(person.birth_date));
    return `${name} sinh ${lunarText(lunar)} (tức ${formatDateVN(person.birth_date)} dương lịch).`;
}

async function handleLunarDate({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const { intent, entities } = parsed;
    const reply = (answer, people = []) => ({ success: true, intent, answer, confidence: parsed.confidence || 0.88, people });
    if (entities.mode !== 'birth') return reply(describeCalendar(entities));
    if (entities.self && !currentMemberId) return { ...reply(needsCurrentPersonAnswer()), confidence: 0.2, needsPersonSelection: true };
    const found = entities.self
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, intent, entities.targetName, currentMemberId);
    if (!found) return null; // đã hỏi lại hoặc báo không tìm thấy qua res
    return reply(describeLunarBirth(found), [{ id: found.id, name: relationshipEngine.personName(found) }]);
}

module.exports = { handleLunarDate, describeCalendar, describeLunarBirth, vietnamToday };
