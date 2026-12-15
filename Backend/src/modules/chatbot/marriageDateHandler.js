// Ngày cưới ghi trong gia phả (intents/marriageDate.js). Đọc đồ thị của đúng dòng họ, đã lọc theo quyền người xem.
const relationshipEngine = require('./relationshipEngine');
const { isoDate, formatDateWithPrecision } = require('./chatbotFormat');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { parentOf } = require('./familySideHandler');

const STATUS_NOTE = { divorced: 'đã ly hôn', separated: 'đã ly thân', annulled: 'hôn nhân đã hủy' };

function marriageLine(graph, family) {
    const pair = [family.father_id, family.mother_id].map((id) => graph.people.get(Number(id))).filter(Boolean);
    if (pair.length < 2) return null;
    const names = pair.map((person) => relationshipEngine.personName(person)).join(' và ');
    const note = STATUS_NOTE[family.relationship_status] ? ` (${STATUS_NOTE[family.relationship_status]})` : '';
    // "ngày dd/mm/yyyy", "năm 1990"…; null khi chưa ghi hoặc ghi là không rõ.
    const day = isoDate(family.marriage_date) ? formatDateWithPrecision(family.marriage_date, family.marriage_date_precision || 'exact') : null;
    return { text: day ? `${names} cưới ${day}${note}.` : `Gia phả chưa ghi ngày cưới của ${names}${note}.`, pair };
}

// Hàm thuần: các cuộc hôn nhân của một người.
function marriagesOf(graph, personId) {
    const id = Number(personId);
    return [...graph.families.values()]
        .filter((family) => Number(family.father_id) === id || Number(family.mother_id) === id)
        .map((family) => marriageLine(graph, family))
        .filter(Boolean);
}

// Hàm thuần: hôn nhân của cha mẹ một người (gia đình mà người đó là con).
function parentsMarriage(graph, childId) {
    const parents = ['paternal', 'maternal'].map((side) => parentOf(graph, Number(childId), side));
    if (parents.some((parent) => !parent)) return [];
    const family = [...graph.families.values()].find((item) => Number(item.father_id) === Number(parents[0].id) && Number(item.mother_id) === Number(parents[1].id));
    return family ? [marriageLine(graph, family)].filter(Boolean) : [];
}

const COUPLE_WORD = { parents: 'cha mẹ bạn', paternal: 'ông bà nội của bạn', maternal: 'ông bà ngoại của bạn' };

async function handleMarriageDate({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const { intent } = parsed;
    const { couple, self, targetName } = parsed.entities;
    const reply = (answer, lines = []) => ({
        success: true,
        intent,
        answer,
        confidence: parsed.confidence || 0.86,
        people: lines.flatMap((line) => line.pair).map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    });
    if ((couple || self) && !currentMemberId) return { ...reply(needsCurrentPersonAnswer()), confidence: 0.2, needsPersonSelection: true };
    let person = null;
    if (!couple && !self) {
        person = await resolveNamedPerson(res, clanId, intent, targetName, currentMemberId);
        if (!person) return null; // đã hỏi lại hoặc báo không tìm thấy qua res
    }
    const graph = await relationshipEngine.loadClanGraph(clanId);
    if (couple) {
        const side = couple === 'parents' ? null : parentOf(graph, Number(currentMemberId), couple);
        const childId = couple === 'parents' ? currentMemberId : side?.id;
        const lines = childId ? parentsMarriage(graph, childId) : [];
        return reply(lines.length ? lines[0].text : `Gia phả chưa ghi đủ ${COUPLE_WORD[couple]} nên chưa có ngày cưới.`, lines);
    }
    const id = self ? currentMemberId : person.id;
    const lines = marriagesOf(graph, id);
    const whose = self ? 'bạn' : relationshipEngine.personName(person);
    return reply(lines.length ? lines.map((line) => line.text).join('\n') : `Gia phả chưa ghi hôn nhân nào của ${whose}.`, lines);
}

module.exports = { handleMarriageDate, marriagesOf, parentsMarriage };
