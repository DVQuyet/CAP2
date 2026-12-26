const { anniversaryAnswerFor } = require('../anniversaryDates');
const { dateParts, formatDateVN } = require('../chatbotFormat');
const { resolveNamedPerson } = require('../chatbotPeople');
const { queryOptional } = require('../chatbotUtils');
const { needsCurrentPersonAnswer } = require('../dataIntentHandlers');
const { computeClanFounders } = require('./generationHandlers');
const relationshipEngine = require('../relationshipEngine');
const { daysBetween } = require('../../../shared/utils/isoCalendar');
const { vietnamToday } = require('../../../shared/utils/vietnamDate');

async function findEventsByKeyword({ clanId, accountId, keyword }) {
    const like = `%${keyword}%`;
    const clanEvents = await queryOptional(
        `SELECT id, title, event_date, start_date, end_date FROM events WHERE clan_id = ? AND title LIKE ? ORDER BY COALESCE(start_date, event_date) ASC LIMIT 20`,
        [clanId, like]
    );
    const calendarEvents = accountId ? await queryOptional(
        `SELECT id, title, event_date, event_time FROM calendar_events WHERE clan_id = ? AND title LIKE ? AND (visibility = 'global' OR creator_account_id = ?) ORDER BY event_date ASC LIMIT 20`,
        [clanId, like, accountId]
    ) : [];
    const iso = (value) => {
        const parts = dateParts(value);
        return parts ? `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}` : null;
    };
    return [
        ...clanEvents.map((row) => ({ title: row.title, start: iso(row.start_date || row.event_date), end: iso(row.end_date || row.start_date || row.event_date), time: '' })),
        ...calendarEvents.map((row) => ({ title: row.title, start: iso(row.event_date), end: iso(row.event_date), time: row.event_time || '' })),
    ].filter((item) => item.start);
}

function describeEventMatch(events, keyword, now = new Date()) {
    const today = vietnamToday(now);
    const upcoming = events.filter((item) => item.end >= today).sort((a, b) => a.start.localeCompare(b.start));
    const range = (item) => (item.end && item.end !== item.start ? `${formatDateVN(item.start)} - ${formatDateVN(item.end)}` : formatDateVN(item.start));
    if (upcoming.length) {
        const first = upcoming[0];
        const days = daysBetween(today, first.start);
        const when = days > 0 ? ` (còn ${days} ngày)` : days === 0 ? ' (hôm nay)' : ' (đang diễn ra)';
        const more = upcoming.length > 1 ? ` Sau đó: ${upcoming.slice(1, 3).map((item) => `${item.title} (${range(item)})`).join('; ')}.` : '';
        return `Theo lịch của dòng họ, ${first.title}: ${range(first)}${first.time ? ` lúc ${first.time}` : ''}${when}.${more}`;
    }
    const past = events.sort((a, b) => b.start.localeCompare(a.start))[0];
    if (past) return `Chưa có lịch sắp tới cho "${keyword}". Lần gần nhất: ${past.title} (${range(past)}).`;
    return null;
}

async function handlePersonAnniversary({ res, clanId, currentMemberId, accountId, parsed }) {
    const entities = parsed.entities || {};
    if (entities.preferEvent) {
        const events = await findEventsByKeyword({ clanId, accountId, keyword: entities.preferEvent });
        const text = describeEventMatch(events, entities.preferEvent);
        if (text) return { success: true, intent: parsed.intent, answer: text, confidence: 0.82 };
    }
    let people = [];
    if (entities.source === 'clan') {
        const graph = await relationshipEngine.loadClanGraph(clanId);
        const { founders } = computeClanFounders(graph);
        people = founders.slice(0, 1);
    } else if (entities.source === 'kinship') {
        if (!currentMemberId) return { success: true, intent: parsed.intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
        people = (await relationshipEngine.findPeopleByKinshipTerm(currentMemberId, entities.kinshipTerm, { clanId })).map((item) => item.person);
    } else {
        const person = await resolveNamedPerson(res, clanId, parsed.intent, entities.targetName, currentMemberId);
        if (!person) return null;
        people = [person];
    }
    if (!people.length) {
        return { success: true, intent: parsed.intent, answer: 'Theo dữ liệu gia phả hiện tại, tôi chưa xác định được người bạn hỏi ngày giỗ.', confidence: 0.4 };
    }
    return {
        success: true,
        intent: parsed.intent,
        answer: people.map((person) => anniversaryAnswerFor(person, { countdown: entities.countdown })).join(' '),
        confidence: parsed.confidence || 0.84,
        people: people.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

async function handleEventLookup({ clanId, accountId, parsed }) {
    const keyword = String(parsed.entities?.keyword || '').trim();
    const events = keyword ? await findEventsByKeyword({ clanId, accountId, keyword }) : [];
    return {
        success: true,
        intent: parsed.intent,
        answer: describeEventMatch(events, keyword) || `Chưa tìm thấy sự kiện "${keyword}" trong lịch của dòng họ.`,
        confidence: events.length ? 0.84 : 0.5,
    };
}

module.exports = { handlePersonAnniversary, handleEventLookup, describeEventMatch };
