// Người được nhắc trong câu hỏi { self, names } -> hồ sơ người đó, dùng chung cho các ý định mới.
// Trả { person, graph } hoặc { payload } (chưa biết người hỏi là ai / không thấy người này) hoặc { payload: null } khi đã
// hỏi lại qua res. Người không có trong đồ thị theo quyền người hỏi thì coi như không tìm thấy, trừ chính người hỏi.
const relationshipEngine = require('./relationshipEngine');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

async function loadAskedPerson({ res, resolveNamedPerson, clanId, currentMemberId, parsed }, side) {
    const { intent } = parsed;
    if (side.self && !currentMemberId) {
        return { payload: { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true, people: [] } };
    }
    const found = side.self
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, intent, side.names, currentMemberId);
    if (!found && res?.headersSent) return { payload: null };
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const person = found && (graph.people.get(Number(found.id)) || (Number(found.id) === Number(currentMemberId) ? found : null));
    if (!person) return { payload: { success: true, intent, answer: 'Tôi chưa tìm thấy người này trong gia phả.', confidence: 0.3, people: [] } };
    return { person, graph };
}

const peopleRefs = (people, max = 30) => people.slice(0, max).map((person) => ({ id: person.id, name: relationshipEngine.personName(person) }));

module.exports = { loadAskedPerson, peopleRefs };
