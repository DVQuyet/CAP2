// Vợ/chồng của một nhóm cháu của người hỏi (entities.ofKin do intents/family.js và intents/inLawChain.js đặt):
//   "Cháu dâu của tôi là ai?", "Cháu rể của tôi là ai?"   -> liệt kê (list)
//   "Vợ của cháu trai tôi", "Chồng của cháu nội tôi"       -> chọn đúng một người cháu rồi trả lời như câu "vợ của X"
// Người cháu tra theo nhãn xưng hô trên đồ thị của dòng họ (resolveKinshipChain, đã lọc theo quyền xem), cùng cách
// câu "Cháu trai của tôi là ai?" đang hiểu chữ "cháu". Lọc theo giới: "vợ của …" chỉ giữ người nam, "chồng của …"
// chỉ giữ người nữ; người chưa ghi giới tính thì giữ lại. Còn nhiều người thì hỏi lại, không đoán.
const { ambiguityResponse, resolveNamedPerson } = require('../chatbotPeople');
const { needsCurrentPersonAnswer } = require('../dataIntentHandlers');
const relationshipEngine = require('../relationshipEngine');

const nameOf = (person) => relationshipEngine.personName(person);
// Không phải giới `gender` (1 nam, 2 nữ); người chưa ghi giới tính cũng tính là "không phải" nên được giữ lại.
const notGender = (person, gender) => (Number(person?.gender) || 0) !== gender;

function spousesOf(graph, personId) {
    const seen = new Set();
    return (graph.adjacency.get(Number(personId)) || [])
        .filter((edge) => edge.type === 'spouse' && graph.people.has(Number(edge.to)))
        .filter((edge) => (seen.has(Number(edge.to)) ? false : seen.add(Number(edge.to))))
        .map((edge) => graph.people.get(Number(edge.to)));
}

// "Cháu dâu của tôi": vợ của các cháu (không tính cháu gái); "cháu rể": chồng của các cháu (không tính cháu trai).
function listAnswer({ graph, kin, ofKin, parsed, subject, ownerLabel }) {
    const owner = ofKin.gender === 1 ? 'vợ' : 'chồng';
    const found = new Map();
    for (const person of kin) {
        for (const spouse of spousesOf(graph, person.id)) {
            if (notGender(spouse, ofKin.gender) && !found.has(Number(spouse.id))) found.set(Number(spouse.id), { spouse, of: person });
        }
    }
    const items = [...found.values()];
    if (parsed.entities.count) return { success: true, intent: parsed.intent, answer: `Theo dữ liệu gia phả hiện tại, ${ownerLabel} có ${items.length} ${ofKin.label}.`, confidence: parsed.confidence, people: [] };
    if (!items.length) {
        return { success: true, intent: parsed.intent, answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy ${subject}.`, confidence: 0.5, people: [] };
    }
    const list = items.map((item) => `${nameOf(item.spouse)} (${owner} của ${nameOf(item.of)})`).join(', ');
    return {
        success: true,
        intent: parsed.intent,
        answer: `Theo dữ liệu gia phả hiện tại, ${subject} ${items.length > 1 ? 'gồm' : 'là'}: ${list}.`,
        confidence: parsed.confidence,
        people: items.map((item) => ({ id: item.spouse.id, name: nameOf(item.spouse) })),
    };
}

// Trả { target } (đã chọn được một người cháu) hoặc { target: null, reply } (reply = null khi đã hỏi lại qua res).
async function resolveSpouseKin({ res, clanId, currentMemberId, parsed }) {
    const { ofKin, targetName } = parsed.entities;
    const self = targetName[0] === 'tôi';
    if (self && !currentMemberId) {
        return { target: null, reply: { success: true, intent: parsed.intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true } };
    }
    const named = self ? null : await resolveNamedPerson(res, clanId, parsed.intent, targetName, currentMemberId);
    if (!self && !named) return { target: null, reply: null };
    const ownerLabel = named ? nameOf(named) : 'bạn';
    const subject = `${ofKin.label} của ${ownerLabel}`;
    const turn = res?.locals?.chatbotTurn;
    // Người dùng vừa chọn một người ở câu hỏi lại của chính câu này.
    if (!ofKin.list && turn?.forced?.personId && turn.forced.subject === subject) {
        const chosen = await relationshipEngine.getPerson(turn.forced.personId, { clanId });
        turn.forced = null;
        if (chosen) return { target: chosen, reply: null };
    }
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const chain = await relationshipEngine.resolveKinshipChain(named?.id || currentMemberId, [ofKin.key], { clanId });
    const all = (chain.ok ? chain.last : []).map((item) => graph.people.get(Number(item.id))).filter(Boolean);
    const kin = all.filter((person) => notGender(person, ofKin.gender === 1 ? 2 : 1));
    if (ofKin.list) return { target: null, reply: listAnswer({ graph, kin, ofKin, parsed, subject, ownerLabel }) };
    if (kin.length === 1) return { target: kin[0], reply: null };
    if (!kin.length) {
        return { target: null, reply: { success: true, intent: parsed.intent, answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy ${subject}.`, confidence: 0.5, people: [] } };
    }
    await ambiguityResponse(res, parsed.intent, kin, subject, clanId);
    return { target: null, reply: null };
}

module.exports = { resolveSpouseKin };
