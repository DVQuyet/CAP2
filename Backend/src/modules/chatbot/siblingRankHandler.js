// "Em út của X", "trong anh chị em của X ai lớn nhất": con của cùng cha (hoặc mẹ), xếp theo thứ tự gia phả
// (childOrder.orderedChildrenOf). Chỉ dùng đồ thị của đúng dòng họ, đã lọc theo quyền người hỏi.
const relationshipEngine = require('./relationshipEngine');
const { orderedChildrenOf } = require('./childOrder');
const { selfOrNamedPerson } = require('./selfTarget');
const { dateParts } = require('./chatbotFormat');

// Anh chị em của một người kể cả chính họ, theo thứ tự; rỗng khi gia phả chưa ghi cha mẹ.
function siblingsOf(graph, personId) {
    const id = Number(personId);
    for (const [familyId, rows] of graph.childrenByFamily) {
        if (!rows.some((row) => Number(row.person_id) === id)) continue;
        const family = graph.families.get(Number(familyId));
        const parentId = family && (family.father_id || family.mother_id);
        if (parentId) return orderedChildrenOf(graph, parentId).map((item) => item.person);
    }
    return [];
}

// Anh chị em trùng tên thì kèm năm sinh để biết là ai.
function siblingLabel(siblings, person) {
    const name = relationshipEngine.personName(person);
    const twins = siblings.filter((other) => relationshipEngine.personName(other) === name).length > 1;
    const year = twins ? dateParts(person.birth_date)?.year : null;
    return year ? `${name} (sinh ${year})` : name;
}

function describeSiblingRank(graph, target, { order, youngerOnly }) {
    const name = relationshipEngine.personName(target);
    const siblings = siblingsOf(graph, target.id);
    if (siblings.length < 2) {
        return { answer: `Theo dữ liệu gia phả hiện tại, tôi chưa thấy anh chị em nào của ${name}.`, picked: null };
    }
    const picked = order === 'first' ? siblings[0] : siblings[siblings.length - 1];
    const self = Number(picked.id) === Number(target.id);
    const basis = 'Thứ tự dựa theo thứ tự con và năm sinh ghi trong gia phả.';
    if (self && youngerOnly) {
        return { answer: `Theo dữ liệu gia phả hiện tại, ${name} là con út nên chưa ghi nhận người em nào. ${basis}`, picked };
    }
    const label = youngerOnly ? `em út của ${name}` : `người ${order === 'first' ? 'lớn' : 'nhỏ'} nhất trong anh chị em của ${name}`;
    const pickedName = siblingLabel(siblings, picked);
    const who = self ? `chính ${pickedName}` : pickedName;
    return { answer: `Theo dữ liệu gia phả hiện tại, ${label} là ${who}. ${basis}`, picked };
}

// Anh em trai / chị em gái của một người (không tính chính họ).
function describeSiblingsBySex(graph, target, gender) {
    const name = relationshipEngine.personName(target);
    const word = gender === 1 ? 'anh em trai' : 'chị em gái';
    const siblings = siblingsOf(graph, target.id);
    const found = siblings
        .filter((person) => Number(person.id) !== Number(target.id) && Number(person.gender) === gender);
    const answer = found.length
        ? `Theo dữ liệu gia phả hiện tại, ${name} có ${found.length} ${word}: ${found.map((person) => siblingLabel(siblings, person)).join(', ')}.`
        : `Theo dữ liệu gia phả hiện tại, tôi chưa thấy ${word} nào của ${name}.`;
    return { answer, found };
}

async function handleSiblingRank({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const { target, reply } = await selfOrNamedPerson(resolveNamedPerson, { res, clanId, currentMemberId, parsed });
    if (!target) return reply;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const { gender } = parsed.entities;
    const bySex = gender ? describeSiblingsBySex(graph, target, gender) : null;
    const { answer, picked } = bySex ? { answer: bySex.answer, picked: bySex.found[0] || null } : describeSiblingRank(graph, target, parsed.entities);
    const listed = bySex ? bySex.found : [picked].filter(Boolean);
    return {
        success: true,
        intent: parsed.intent,
        answer,
        confidence: picked ? parsed.confidence : 0.5,
        subjectPerson: { id: target.id, name: relationshipEngine.personName(target) },
        people: listed.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

module.exports = { handleSiblingRank, describeSiblingRank, describeSiblingsBySex, siblingsOf };
