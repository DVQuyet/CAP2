// Gia đình của một người theo gia phả (intents/household.js): vợ/chồng và các con; người chưa có vợ/chồng, con
// thì là cha mẹ và anh chị em. Dùng đồ thị của đúng dòng họ, đã lọc theo quyền người xem; không đọc liên hệ.
const relationshipEngine = require('./relationshipEngine');
const { orderedChildrenOf } = require('./childOrder');
const { dateParts } = require('./chatbotFormat');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

const ENDED = new Set(['divorced', 'separated', 'annulled']);

function label(person) {
    const year = person.birth_date_precision === 'unknown' ? null : dateParts(person.birth_date)?.year;
    const notes = [year ? `sinh ${year}` : null, Number(person.is_living) === 0 ? 'đã mất' : null].filter(Boolean);
    return `${relationshipEngine.personName(person)}${notes.length ? ` (${notes.join(', ')})` : ''}`;
}

const spouseWord = (person) => (Number(person.gender) === 1 ? 'chồng' : Number(person.gender) === 2 ? 'vợ' : 'vợ/chồng');

function spousesOf(graph, personId) {
    const found = new Map();
    for (const family of graph.families.values()) {
        const pair = [Number(family.father_id), Number(family.mother_id)];
        if (!pair.includes(personId) || ENDED.has(String(family.relationship_status || ''))) continue;
        const other = graph.people.get(pair[0] === personId ? pair[1] : pair[0]);
        if (other) found.set(Number(other.id), other);
    }
    return [...found.values()];
}

function birthFamilyOf(graph, personId) {
    const edges = graph.adjacency.get(personId) || [];
    const parents = ['father', 'mother']
        .map((type) => edges.find((edge) => edge.type === type))
        .map((edge) => edge && graph.people.get(Number(edge.to)))
        .filter(Boolean);
    const siblings = new Map();
    parents.forEach((parent) => orderedChildrenOf(graph, parent.id).forEach(({ person }) => {
        if (Number(person.id) !== personId) siblings.set(Number(person.id), person);
    }));
    return { parents, siblings: [...siblings.values()] };
}

// Hàm thuần trên đồ thị. self: người được hỏi là chính người đang hỏi.
function describeHousehold(graph, person, { self = false } = {}) {
    const id = Number(person.id);
    const whose = self ? 'bạn' : relationshipEngine.personName(person);
    const spouses = spousesOf(graph, id);
    const children = orderedChildrenOf(graph, id).map((item) => item.person);
    const own = spouses.length || children.length;
    const birth = own ? null : birthFamilyOf(graph, id);
    const others = own ? [...spouses, ...children] : [...birth.parents, ...birth.siblings];
    if (!others.length) {
        return { answer: `Gia phả chưa ghi vợ/chồng, con hay cha mẹ của ${whose} nên tôi chưa biết gia đình gồm những ai.`, members: [] };
    }
    const lines = own
        ? [...spouses.map((spouse) => `- ${spouseWord(spouse)}: ${label(spouse)}`), children.length ? `- ${children.length} con: ${children.map(label).join(', ')}` : null]
        : [birth.parents.length ? `- cha mẹ: ${birth.parents.map(label).join(', ')}` : null, birth.siblings.length ? `- ${birth.siblings.length} anh chị em: ${birth.siblings.map(label).join(', ')}` : null];
    const scope = own ? 'vợ/chồng và các con, chưa tính dâu rể, cháu' : 'cha mẹ và anh chị em, vì gia phả chưa ghi vợ/chồng, con';
    const members = [person, ...others];
    const heading = `Theo gia phả, gia đình ${whose} có ${members.length} người tính cả ${self ? 'bạn' : whose} (${scope}):`;
    return { answer: [heading, ...lines.filter(Boolean)].join('\n'), members };
}

// Hàm thuần: nhà vợ/chồng = cha mẹ và anh chị em của vợ/chồng (kể cả chính người đó).
function describeSpouseSide(graph, person, word) {
    const gender = word === 'vợ' ? 2 : 1;
    const spouses = spousesOf(graph, Number(person.id)).filter((spouse) => Number(spouse.gender) === gender);
    if (!spouses.length) return { answer: `Gia phả chưa ghi ${word} của bạn.`, members: [] };
    const members = [];
    const blocks = spouses.map((spouse) => {
        const { parents, siblings } = birthFamilyOf(graph, Number(spouse.id));
        const name = relationshipEngine.personName(spouse);
        if (!parents.length) return `Gia phả chưa ghi cha mẹ của ${word} bạn (${name}) nên tôi chưa biết nhà ${word} gồm những ai.`;
        members.push(spouse, ...parents, ...siblings);
        return [
            `Theo gia phả, nhà ${word} bạn (cha mẹ và anh chị em của ${name}) có ${parents.length + siblings.length + 1} người tính cả ${name}:`,
            `- cha mẹ: ${parents.map(label).join(', ')}`,
            siblings.length ? `- ${siblings.length} anh chị em: ${siblings.map(label).join(', ')}` : null,
        ].filter(Boolean).join('\n');
    });
    return { answer: blocks.join('\n'), members };
}

async function handleHousehold({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const { intent } = parsed;
    const side = parsed.entities.person;
    if (side.self && !currentMemberId) return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    const found = side.self
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, intent, side.names, currentMemberId);
    if (!found) return null; // đã hỏi lại chọn người hoặc báo không tìm thấy qua res
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const person = graph.people.get(Number(found.id)) || found;
    const { answer, members } = side.spouseSide ? describeSpouseSide(graph, person, side.spouseSide) : describeHousehold(graph, person, { self: side.self });
    return {
        success: true,
        intent,
        answer,
        confidence: parsed.confidence || 0.86,
        people: members.map((item) => ({ id: item.id, name: relationshipEngine.personName(item) })),
    };
}

module.exports = { handleHousehold, describeHousehold, describeSpouseSide };
