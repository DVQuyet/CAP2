// "Giỗ đầu của ông nội là ngày nào?" (intents/firstAnniversary.js): giỗ đầu (tiểu tường) là lần giỗ đầu tiên, đúng một năm
// âm lịch sau ngày mất. Tính bằng lịch âm sẵn có (calendar.controller): ngày mất dương -> âm, cộng một năm âm, đổi lại dương.
// Chỉ dùng dữ liệu gia phả của đúng dòng họ (tìm người như câu ngày giỗ); không gọi LLM.
const relationshipEngine = require('./relationshipEngine');
const { formatDateVN, dateParts } = require('./chatbotFormat');
const { parseLunarMonthDay, daysUntil } = require('./anniversaryDates');
const { anniversaryInLunarYear, shiftNote } = require('../calendar/lunarAnniversary');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

const isoOf = (parts) => `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;

// Hàm thuần (trừ lịch âm): câu trả lời giỗ đầu của một người. now: "hôm nay" (test truyền ngày cố định).
function firstAnniversaryAnswer(person, now = new Date()) {
    const calendar = require('../calendar/calendar.controller');
    const name = relationshipEngine.personName(person);
    if (Number(person.is_living) === 1) return `${name} còn sống nên chưa có ngày giỗ.`;
    const parts = dateParts(person.death_date);
    const exact = parts && (!person.death_date_precision || person.death_date_precision === 'exact');
    if (exact) {
        const death = calendar.solarIsoToLunar(isoOf(parts));
        const firstYear = death ? anniversaryInLunarYear(death, death.year + 1) : null;
        const first = firstYear?.iso || null;
        if (death && first) {
            const lunar = `ngày ${firstYear.day}/${firstYear.month} âm lịch năm ${death.year + 1}`;
            const days = daysUntil(first, now);
            const when = days > 0 ? `, còn ${days} ngày nữa` : days === 0 ? ', chính là hôm nay' : ' (đã qua)';
            return `Giỗ đầu của ${name} là ${lunar}, tức ${formatDateVN(first)} dương lịch${when}. `
                + `${name} mất ngày ${formatDateVN(isoOf(parts))} (${death.day}/${death.month}${death.leap ? ' nhuận' : ''} âm lịch năm ${death.year}).`
                + `${death.leap ? ' Mất vào tháng nhuận nên giỗ tính theo tháng thường.' : ''}${shiftNote(firstYear) ? ` ${shiftNote(firstYear)}` : ''}`;
        }
    }
    const recorded = parseLunarMonthDay(person.death_anniversary_lunar);
    if (recorded && parts?.year) {
        return `Giỗ đầu của ${name} là ngày ${recorded.day}/${recorded.month} âm lịch, một năm sau năm mất (${parts.year}); `
            + 'gia phả chưa ghi ngày mất chính xác nên tôi chưa đổi được sang ngày dương lịch.';
    }
    return `Gia phả chưa ghi ngày mất của ${name} nên tôi chưa tính được ngày giỗ đầu.`;
}

async function peopleFor({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const entities = parsed.entities || {};
    if (entities.source === 'kinship') {
        const found = await relationshipEngine.findPeopleByKinshipTerm(currentMemberId, entities.kinshipTerm, { clanId });
        return found.map((item) => item.person);
    }
    const person = await resolveNamedPerson(res, clanId, parsed.intent, entities.targetName, currentMemberId);
    return person ? [person] : null;
}

async function handleFirstAnniversary(ctx) {
    const { currentMemberId, parsed } = ctx;
    const intent = parsed.intent;
    if (parsed.entities?.source === 'kinship' && !currentMemberId) {
        return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    }
    const people = await peopleFor(ctx);
    if (!people) return null; // đã hỏi lại chọn người hoặc báo không tìm thấy qua res
    if (!people.length) {
        return { success: true, intent, answer: 'Theo dữ liệu gia phả hiện tại, tôi chưa xác định được người bạn hỏi ngày giỗ đầu.', confidence: 0.4 };
    }
    return {
        success: true,
        intent,
        answer: people.map((person) => firstAnniversaryAnswer(person)).join(' '),
        confidence: parsed.confidence || 0.84,
        people: people.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

module.exports = { handleFirstAnniversary, firstAnniversaryAnswer };
