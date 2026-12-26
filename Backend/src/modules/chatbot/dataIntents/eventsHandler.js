// Sự kiện, lịch, ngày giỗ, sinh nhật sắp tới.
const { queryOptional } = require('../chatbotUtils');
const { savedEventsBetween } = require('../visibleCalendarEvents');
const { visiblePersonIds } = require('../visiblePeople');
const { formatDateVN } = require('../chatbotFormat');
const { vietnamToday } = require('../../../shared/utils/vietnamDate');
const { addDays, weekday, isoParts, isoFromParts } = require('../../../shared/utils/isoCalendar');
const { explainResolvedIntent } = require('./explain');
const { formatDateOnly } = require('./personText');

// Khoảng thời gian trong câu hỏi ("hôm nay", "tuần này", "tháng sau"...). Mặc định: 60 ngày tới.
function resolveEventWindow(name, now = new Date()) {
    const today = vietnamToday(now);
    const { year, month } = isoParts(today);
    const day = (offset, base = today) => addDays(base, offset);
    switch (name) {
        case 'today': return { from: today, to: today, label: 'hôm nay', bounded: true };
        case 'tomorrow': return { from: day(1), to: day(1), label: 'ngày mai', bounded: true };
        case 'week': return { from: today, to: day(7), label: 'trong 7 ngày tới', bounded: true };
        case 'next_week': {
            const monday = day(7 - ((weekday(today) + 6) % 7));
            return { from: monday, to: day(6, monday), label: 'tuần sau', bounded: true };
        }
        case 'month':
            return { from: today, to: isoFromParts(year, month + 1, 0), label: 'trong tháng này', bounded: true };
        case 'next_month':
            return {
                from: isoFromParts(year, month + 1, 1),
                to: isoFromParts(year, month + 2, 0),
                label: 'trong tháng sau',
                bounded: true,
            };
        default:
            return { from: today, to: day(60), label: 'trong 60 ngày tới', bounded: false };
    }
}

// Ngày giỗ/sinh nhật được tính từ gia phả (ngày giỗ âm lịch hoặc ngày mất, ngày sinh chính xác), không nằm trong bảng events.
async function loadPersonEvents(clanId, { from, to, types, limit = 8 }) {
    try {
        const { buildYearlyPersonEvents } = require('../../calendar/calendar.controller');
        const items = await buildYearlyPersonEvents({ clanId, from, to });
        const visible = await visiblePersonIds(clanId);
        // Mục gắn với một người trên cây chỉ hiện khi người hỏi được thấy người đó; mục không gắn người thì giữ.
        const allowed = (item) => item.person_id == null || visible.has(Number(item.person_id));
        return items
            .filter((item) => types.includes(item.type) && allowed(item))
            .sort((a, b) => String(a.date).localeCompare(String(b.date)))
            .slice(0, limit);
    } catch (error) {
        console.error('loadPersonEvents error:', error?.message || error);
        return [];
    }
}

const EVENT_KIND_TYPES = {
    death_anniversary: ['death_anniversary'],
    birthday: ['birthday'],
};

async function handleEventsIntent({ clanId, accountId = null, user = null, message, parsed, context, planner }) {
    const entities = parsed?.entities && !Array.isArray(parsed.entities) ? parsed.entities : {};
    const asksAnniversary = /gi[oỗ]|giỗ|ky nhat|kỵ nhật/i.test(String(message || '').normalize('NFC'));
    const kind = entities.kind || (asksAnniversary ? 'death_anniversary' : null);
    const range = resolveEventWindow(entities.window);
    const { from: fromIso, to: toIso } = range;

    // Không nêu mốc thời gian: giữ cách cũ (mọi sự kiện chưa kết thúc, tối đa 5).
    const events = kind ? [] : await queryOptional(
        `SELECT title, event_date, start_date, end_date, description
         FROM events
         WHERE clan_id = ?
           AND COALESCE(end_date, event_date, start_date) >= ?
           AND COALESCE(start_date, event_date, end_date) <= ?
         ORDER BY COALESCE(start_date, event_date) ASC
         LIMIT ${range.bounded ? 8 : 5}`,
        [clanId, fromIso, range.bounded ? toIso : '9999-12-31']
    );

    // Lịch do người dùng/quản lý thêm (kể cả qua trợ lý): lịch chung của dòng họ hoặc lịch cá nhân của chính người hỏi.
    const calendarEvents = kind ? [] : await savedEventsBetween({ clanId, user, accountId, from: fromIso, to: toIso });

    const personTypes = kind ? EVENT_KIND_TYPES[kind] || ['death_anniversary'] : ['death_anniversary', 'birthday'];
    const personEvents = await loadPersonEvents(clanId, { from: range.from, to: range.to, types: personTypes });
    const anniversaries = personEvents.filter((item) => item.type === 'death_anniversary');
    const birthdays = personEvents.filter((item) => item.type === 'birthday');

    const resolvedData = { type: 'events_upcoming', data: events, calendar: calendarEvents, anniversaries, birthdays, window: entities.window || 'default' };
    const ai = await explainResolvedIntent({ intent: parsed.intent, message, resolvedData, context });

    const clanEventText = events.length
        ? `Sự kiện ${range.label}: ${events.map((event) => `${event.title} (${formatDateVN(event.start_date || event.event_date) || 'chưa rõ ngày'}${event.end_date && formatDateOnly(event.end_date) !== formatDateOnly(event.start_date || event.event_date) ? ` - ${formatDateVN(event.end_date)}` : ''})`).join(', ')}.`
        : '';
    const calendarText = calendarEvents.length
        ? `Lịch ${range.label}: ${calendarEvents.map((event) => `${event.title} (${formatDateVN(event.event_date)}${event.event_time ? ` lúc ${event.event_time}` : ''})`).join('; ')}.`
        : '';
    const anniversaryText = anniversaries.length
        ? `Ngày giỗ ${range.label}: ${anniversaries.map((item) => `${item.title.replace(/^Ngày giỗ\s+/, '')} (${formatDateVN(item.date)}${item.anniversary_lunar_date ? `, tức ${String(item.anniversary_lunar_date).split('/').slice(0, 2).join('/')} âm lịch` : ''})`).join('; ')}.`
        : '';
    const birthdayText = birthdays.length
        ? `Sinh nhật ${range.label}: ${birthdays.map((item) => `${item.title.replace(/^Sinh nhật\s+/, '')} (${formatDateVN(item.date)})`).join('; ')}.`
        : '';

    const parts = kind === 'death_anniversary'
        ? [anniversaryText]
        : kind === 'birthday'
            ? [birthdayText]
            : [clanEventText, calendarText, anniversaryText, birthdayText];
    const emptyText = kind === 'death_anniversary'
        ? `Chưa có ngày giỗ nào ${range.label} trong gia phả (cần có ngày mất hoặc ngày giỗ âm lịch trong hồ sơ).`
        : kind === 'birthday'
            ? `Chưa có sinh nhật nào ${range.label} (cần có ngày sinh chính xác trong hồ sơ).`
            : `Không có sự kiện nào ${range.label}.`;
    const fallback = parts.filter(Boolean).join(' ') || emptyText;
    const hasData = events.length || calendarEvents.length || personEvents.length;
    return {
        success: true,
        intent: parsed.intent,
        answer: ai.explanation || fallback,
        confidence: hasData ? (parsed.confidence || 0.75) : 0.4,
        source: 'database',
        planner,
        resolvedData,
        ai: { plannerUsed: planner?.source === 'llm_planner' && planner.accepted, explanationUsed: ai.aiUsed, llmRejected: ai.llmRejected || null },
    };
}

module.exports = { handleEventsIntent };
