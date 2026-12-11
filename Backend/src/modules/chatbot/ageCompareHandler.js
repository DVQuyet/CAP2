// So tuổi hai người theo ngày sinh ghi trong gia phả (intents/ageCompare.js). Chỉ trả tên và năm sinh.
const relationshipEngine = require('./relationshipEngine');
const { dateParts, isoDate } = require('./chatbotFormat');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

function birthOf(person) {
    const parts = person.birth_date_precision === 'unknown' ? null : dateParts(person.birth_date);
    if (!parts) return null;
    const yearOnly = person.birth_date_precision === 'year';
    return { year: parts.year, day: yearOnly ? null : isoDate(person.birth_date) };
}

// Hàm thuần: câu trả lời so tuổi. Chênh lệch tính theo năm sinh.
function describeAgeGap(first, second) {
    const people = [first, second].map((person) => ({ name: relationshipEngine.personName(person), birth: birthOf(person) }));
    const missing = people.filter((item) => !item.birth);
    if (missing.length) {
        return `Gia phả chưa ghi ngày sinh của ${missing.map((item) => item.name).join(' và ')} nên tôi chưa so được tuổi.`;
    }
    const [a, b] = people;
    if (a.birth.year === b.birth.year) {
        const same = `${a.name} và ${b.name} cùng sinh năm ${a.birth.year}`;
        if (!a.birth.day || !b.birth.day || a.birth.day === b.birth.day) return `${same}.`;
        const earlier = a.birth.day < b.birth.day ? a : b;
        return `${same}; ${earlier.name} sinh trước.`;
    }
    const [older, younger] = a.birth.year < b.birth.year ? [a, b] : [b, a];
    return `${older.name} (sinh ${older.birth.year}) lớn tuổi hơn ${younger.name} (sinh ${younger.birth.year}): hơn ${younger.birth.year - older.birth.year} tuổi theo năm sinh.`;
}

async function handleAgeCompare({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const { intent } = parsed;
    const found = [];
    for (const side of parsed.entities.people) {
        if (side.self && !currentMemberId) return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
        const person = side.self
            ? await relationshipEngine.getPerson(currentMemberId, { clanId })
            : await resolveNamedPerson(res, clanId, intent, side.names, currentMemberId);
        if (!person) return null; // đã hỏi lại chọn người hoặc báo không tìm thấy qua res
        found.push(person);
    }
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const [first, second] = found.map((person) => graph.people.get(Number(person.id)) || person);
    if (Number(first.id) === Number(second.id)) {
        return { success: true, intent, answer: `Cả hai cách gọi đều chỉ ${relationshipEngine.personName(first)}.`, confidence: 0.6, people: [] };
    }
    return {
        success: true,
        intent,
        answer: describeAgeGap(first, second),
        confidence: parsed.confidence || 0.86,
        people: [first, second].map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

module.exports = { handleAgeCompare, describeAgeGap };
