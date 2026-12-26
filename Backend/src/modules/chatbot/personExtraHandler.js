const { sameDayInYear } = require('../calendar/calendarRecurrence');
// Sinh nhật còn bao lâu, đã mất bao lâu, nghề nghiệp, anh chị em khác mẹ/khác cha (intents/personExtra.js).
// Chỉ đọc dữ liệu gia phả của đúng dòng họ; đồ thị đã lọc theo quyền người xem.
const relationshipEngine = require('./relationshipEngine');
const db = require('../../config/db');
const { dateParts, formatDateVN, isoDate } = require('./chatbotFormat');
const { daysUntil } = require('./anniversaryDates');
const { orderedChildrenOf } = require('./childOrder');
const { parentOf } = require('./familySideHandler');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { vietnamParts } = require('../../shared/utils/vietnamDate');
const nameOf = (person) => relationshipEngine.personName(person);
const pad = (value) => String(value).padStart(2, '0');
// Hàm thuần: số ngày đến sinh nhật dương lịch tới (sinh 29/02 thì năm không nhuận tính 28/02, cùng cách với lịch).
function describeBirthday(person, now = new Date()) {
    if (Number(person.is_living) === 0) return `${nameOf(person)} đã mất; gia phả tính ngày giỗ thay cho sinh nhật.`;
    const parts = !person.birth_date_precision || person.birth_date_precision === 'exact' ? dateParts(person.birth_date) : null;
    if (!parts) return `Gia phả chưa ghi ngày sinh đầy đủ của ${nameOf(person)}.`;
    const iso = (year) => sameDayInYear(isoDate(person.birth_date), year);
    const year = vietnamParts(now).year;
    const next = daysUntil(iso(year), now) >= 0 ? iso(year) : iso(year + 1);
    const days = daysUntil(next, now);
    const day = `${pad(parts.day)}/${pad(parts.month)}`;
    if (days === 0) return `Hôm nay (${day}) là sinh nhật ${nameOf(person)}.`;
    return `Còn ${days} ngày nữa đến sinh nhật ${nameOf(person)} (ngày ${day}, tức ${formatDateVN(next)}).`;
}
function describeSinceDeath(person, now = new Date()) {
    if (Number(person.is_living) === 1) return `${nameOf(person)} còn sống theo gia phả.`;
    const precision = person.death_date_precision || 'exact';
    const parts = precision === 'unknown' ? null : dateParts(person.death_date);
    if (!parts) return `Gia phả chưa ghi ngày mất của ${nameOf(person)}.`;
    const { year, month, day } = vietnamParts(now);
    const before = precision === 'exact' && (month < parts.month || (month === parts.month && day < parts.day));
    const years = year - parts.year - (before ? 1 : 0);
    const when = precision === 'exact' ? `ngày ${formatDateVN(isoDate(person.death_date))}` : `${precision === 'approximate' ? 'khoảng ' : ''}năm ${parts.year}`;
    return `${nameOf(person)} mất ${when}, đến nay ${years > 0 ? `${precision === 'exact' ? '' : 'khoảng '}${years} năm` : 'chưa đầy một năm'}.`;
}
// Hàm thuần: con của cha (hoặc mẹ) mà người mẹ (hoặc cha) kia khác.
function halfSiblingsOf(graph, personId, shared) {
    const sharedSide = shared === 'father' ? 'paternal' : 'maternal';
    const otherSide = shared === 'father' ? 'maternal' : 'paternal';
    const common = parentOf(graph, Number(personId), sharedSide);
    const own = parentOf(graph, Number(personId), otherSide);
    if (!common || !own) return null;
    return orderedChildrenOf(graph, common.id).map((item) => item.person).filter((sibling) => {
        const other = Number(sibling.id) === Number(personId) ? null : parentOf(graph, Number(sibling.id), otherSide);
        return other && Number(other.id) !== Number(own.id);
    });
}

function describeHalfSiblings(graph, person, shared) {
    const label = shared === 'father' ? 'cùng cha khác mẹ' : 'cùng mẹ khác cha';
    const siblings = halfSiblingsOf(graph, person.id, shared);
    if (siblings === null) return { answer: `Gia phả chưa ghi đủ cha mẹ của ${nameOf(person)} nên chưa xác định được anh chị em ${label}.`, people: [] };
    if (!siblings.length) return { answer: `Gia phả không ghi anh chị em ${label} nào của ${nameOf(person)}.`, people: [] };
    return { answer: `Anh chị em ${label} của ${nameOf(person)} theo gia phả: ${siblings.map(nameOf).join(', ')}.`, people: siblings };
}

const SIDE = { paternal: { word: 'nội', parent: 'cha' }, maternal: { word: 'ngoại', parent: 'mẹ' } };

// Quê một bên: quê ghi cho ông nội/ngoại; chưa ghi thì lấy của cha/mẹ và nói rõ.
async function sideHometown(clanId, memberId, side) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const parent = parentOf(graph, Number(memberId), side);
    const { word, parent: parentWord } = SIDE[side];
    if (!parent) return { answer: `Gia phả chưa ghi ${parentWord} của bạn nên chưa biết quê ${word}.`, people: [] };
    const grandfather = parentOf(graph, Number(parent.id), 'paternal');
    for (const [person, label] of [[grandfather, `ông ${word}`], [parent, parentWord]]) {
        if (!person) continue;
        const [rows] = await db.query('SELECT id, hometown FROM people WHERE clan_id = ? AND id IN (?)', [clanId, person.id]);
        if (rows[0]?.hometown) return { answer: `Theo quê quán ghi cho ${label} ${nameOf(person)}, quê ${word} của bạn là ${rows[0].hometown}.`, people: [person] };
    }
    return { answer: `Gia phả chưa ghi quê quán của ông ${word} hay ${parentWord} bạn.`, people: [] };
}

async function handlePersonExtra({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const { intent, entities } = parsed;
    const reply = (answer, people) => ({ success: true, intent, answer, confidence: parsed.confidence || 0.86, people: people.map((item) => ({ id: item.id, name: nameOf(item) })) });
    if (entities.self && !currentMemberId) return { ...reply(needsCurrentPersonAnswer(), []), confidence: 0.2, needsPersonSelection: true };
    if (entities.kind === 'side_hometown') {
        const result = await sideHometown(clanId, currentMemberId, entities.side);
        return reply(result.answer, result.people);
    }
    const found = entities.self
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, intent, entities.targetName, currentMemberId);
    if (!found) return null; // đã hỏi lại hoặc báo không tìm thấy qua res
    if (entities.kind === 'half_siblings') {
        const graph = await relationshipEngine.loadClanGraph(clanId);
        const result = describeHalfSiblings(graph, graph.people.get(Number(found.id)) || found, entities.shared);
        return reply(result.answer, result.people);
    }
    if (entities.kind === 'job' || entities.kind === 'activity') return reply(await require('./personWork').answerWork({ clanId, currentMemberId, person: found, kind: entities.kind, now: entities.now }), [found]);
    const describe = entities.kind === 'birthday' ? describeBirthday : describeSinceDeath;
    return reply(describe(found), [found]);
}

module.exports = { handlePersonExtra, describeBirthday, describeSinceDeath, halfSiblingsOf };
