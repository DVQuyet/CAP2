const { dateParts } = require('../chatbotFormat');
const { resolveNamedPerson, isSelfReferenceName } = require('../chatbotPeople');
const { orderedChildrenOf } = require('../childOrder');
const { needsCurrentPersonAnswer } = require('../dataIntentHandlers');
const { buildParentAnswer } = require('../parentAnswer');
const relationshipEngine = require('../relationshipEngine');

const CHILD_TYPE_NOTES = { adopted: 'con nuôi', heir: 'con thừa tự', step: 'con riêng', foster: 'con nuôi dưỡng' };

function matchesChildFilter(item, filter) {
    if (!filter) return true;
    if (filter === 'adopted') return ['adopted', 'heir', 'foster'].includes(item.childType);
    if (filter === 'step') return item.childType === 'step';
    if (filter === 'biological') return ['biological', 'unknown', ''].includes(item.childType);
    if (filter === 'son') return Number(item.person.gender) === 1;
    if (filter === 'daughter') return Number(item.person.gender) === 2;
    return true;
}

// Con của vợ/chồng với người khác: con ghi "con riêng" trong nhà này, hoặc con của vợ/chồng mà không phải con của người được hỏi.
function spouseStepChildren(graph, personId) {
    const isParent = (family) => [family?.father_id, family?.mother_id].some((id) => Number(id) === Number(personId));
    const mine = new Set([...graph.childrenByFamily].filter(([familyId]) => isParent(graph.families.get(Number(familyId))))
        .flatMap(([, rows]) => rows.filter((row) => row.child_type !== 'step').map((row) => Number(row.person_id))));
    const spouses = (graph.adjacency.get(Number(personId)) || []).filter((edge) => edge.type === 'spouse' && graph.people.has(Number(edge.to)));
    const seen = new Set();
    return spouses.flatMap((edge) => orderedChildrenOf(graph, edge.to))
        .filter((item) => !mine.has(Number(item.person.id)) && !seen.has(Number(item.person.id)) && seen.add(Number(item.person.id)));
}

async function handleListChildren({ res, clanId, currentMemberId, parsed }) {
    const { target, reply } = await require('../selfTarget').selfOrNamedPerson(resolveNamedPerson, { res, clanId, currentMemberId, parsed });
    if (!target) return reply;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const targetName = relationshipEngine.personName(target);
    const filter = parsed.entities.childFilter || null;
    const ofSpouse = filter === 'spouse_step';
    const all = ofSpouse ? spouseStepChildren(graph, target.id) : orderedChildrenOf(graph, target.id);
    const children = all.filter((item) => matchesChildFilter(item, filter));
    const word = { adopted: 'con nuôi', step: 'con riêng', biological: 'con ruột', son: 'con trai', daughter: 'con gái', spouse_step: `con riêng của ${Number(target.gender) === 2 ? 'chồng' : 'vợ'}` }[filter] || 'con';
    const nameWithNote = (item) => (CHILD_TYPE_NOTES[item.childType] && !filter
        ? `${relationshipEngine.personName(item.person)} (${CHILD_TYPE_NOTES[item.childType]})`
        : relationshipEngine.personName(item.person));
    const people = (items) => items.map((item) => ({ id: item.person.id, name: relationshipEngine.personName(item.person) }));

    if (parsed.entities.order) {
        const order = parsed.entities.order;
        const picked = order === 'first' ? children[0] : order === 'last' ? children[children.length - 1] : children[Number(order) - 1];
        if (!picked) {
            return { success: true, intent: parsed.intent, answer: `Theo dữ liệu gia phả hiện tại, chưa đủ dữ liệu con của ${targetName} để xác định.`, confidence: 0.5, people: [] };
        }
        const orderWord = `${filter === 'son' || filter === 'daughter' ? word : 'con'} ${order === 'first' ? 'cả' : order === 'last' ? 'út' : `thứ ${order}`}`;
        // Có con trùng tên thì kèm năm sinh để biết là ai.
        const label = (item) => {
            const name = relationshipEngine.personName(item.person);
            const twins = all.filter((other) => relationshipEngine.personName(other.person) === name).length > 1;
            const year = dateParts(item.person.birth_date)?.year;
            return twins && year ? `${name} (sinh ${year})` : name;
        };
        let answer = `Theo dữ liệu gia phả hiện tại, ${orderWord} của ${targetName} là ${label(picked)}`;
        // "Con trưởng" theo nếp gia phả thường hiểu là con trai trưởng: nêu thêm nếu con cả là con gái.
        if (order === 'first' && Number(picked.person.gender) !== 1) {
            const eldestSon = children.find((item) => Number(item.person.gender) === 1);
            if (eldestSon) answer += `; con trai trưởng là ${label(eldestSon)}`;
        }
        answer += '. Thứ tự dựa theo thứ tự con và năm sinh ghi trong gia phả.';
        return { success: true, intent: parsed.intent, answer, confidence: parsed.confidence, subjectPerson: { id: target.id, name: targetName }, people: people([picked]) };
    }

    let answer;
    if (!children.length) {
        answer = `Theo dữ liệu gia phả hiện tại, tôi chưa thấy dữ liệu ${word} của ${targetName}.`;
    } else if (parsed.entities.count) {
        answer = `Theo dữ liệu gia phả hiện tại, ${targetName} có ${children.length} ${word}: ${children.map(nameWithNote).join(', ')}.`;
    } else {
        answer = `Theo dữ liệu gia phả hiện tại, ${word} của ${targetName} ${children.length > 1 ? 'gồm' : 'là'}: ${children.map(nameWithNote).join(', ')}.`;
    }
    return { success: true, intent: parsed.intent, answer, confidence: parsed.confidence, subjectPerson: { id: target.id, name: targetName }, people: people(children) };
}

// "X là con ruột hay con nuôi?"
async function handleChildStatus({ res, clanId, currentMemberId, parsed }) {
    const person = await resolveNamedPerson(res, clanId, parsed.intent, parsed.entities.targetName, currentMemberId);
    if (!person) return null;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const name = relationshipEngine.personName(person);
    const parts = [];
    for (const [familyId, rows] of graph.childrenByFamily) {
        const row = rows.find((item) => Number(item.person_id) === Number(person.id));
        if (!row) continue;
        const family = graph.families.get(Number(familyId));
        const parents = [family?.father_id, family?.mother_id]
            .map((id) => graph.people.get(Number(id)))
            .filter(Boolean)
            .map(relationshipEngine.personName);
        const kind = CHILD_TYPE_NOTES[String(row.child_type || '')] || 'con ruột';
        parts.push(`${kind}${parents.length ? ` của ${parents.join(' và ')}` : ''}`);
    }
    return {
        success: true,
        intent: parsed.intent,
        answer: parts.length
            ? `Theo dữ liệu gia phả hiện tại, ${name} là ${parts.join('; đồng thời là ')}.`
            : `Gia phả chưa ghi cha mẹ của ${name}.`,
        confidence: parts.length ? parsed.confidence : 0.5,
        person: { id: person.id, name },
    };
}

const ENDED_STATUSES = new Set(['divorced', 'separated', 'annulled']);

// Mô tả một cuộc hôn nhân từ dòng families: "vợ cả", "vợ lẽ", "đã ly hôn".
function describeUnion(family, spouseWord) {
    if (!family) return null;
    const notes = [];
    if (String(family.union_type || '') === 'concubine') notes.push(spouseWord === 'vợ' ? 'vợ lẽ' : 'quan hệ thiếp');
    else if (Number(family.wife_rank) === 1 && spouseWord === 'vợ') notes.push('vợ cả');
    else if (Number(family.wife_rank) > 1 && spouseWord === 'vợ') notes.push(`vợ thứ ${family.wife_rank}`);
    if (ENDED_STATUSES.has(String(family.relationship_status || ''))) notes.push('đã ly hôn');
    return notes.length ? notes.join(', ') : null;
}

async function handleFindSpouse({ res, clanId, currentMemberId, parsed }) {
    // "Vợ của cháu trai tôi", "cháu dâu của tôi": người cháu tra theo xưng hô và lọc theo giới (handlers/spouseOfKin.js).
    const { target, reply } = parsed.entities.ofKin
        ? await require('./spouseOfKin').resolveSpouseKin({ res, clanId, currentMemberId, parsed })
        : await require('../selfTarget').selfOrNamedPerson(resolveNamedPerson, { res, clanId, currentMemberId, parsed });
    if (!target) return reply;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const targetName = relationshipEngine.personName(target);
    const spouseWord = Number(target.gender) === 2 ? 'chồng' : (Number(target.gender) === 1 ? 'vợ' : 'vợ/chồng');
    const seen = new Set();
    let unions = (graph.adjacency.get(Number(target.id)) || [])
        .filter((edge) => edge.type === 'spouse' && graph.people.has(Number(edge.to)))
        .filter((edge) => (seen.has(Number(edge.to)) ? false : seen.add(Number(edge.to))))
        .map((edge) => {
            const family = graph.families.get(Number(edge.familyId)) || null;
            return { person: graph.people.get(Number(edge.to)), family, note: describeUnion(family, spouseWord) };
        });
    if (parsed.entities.rank === 'secondary') {
        unions = unions.filter((item) => String(item.family?.union_type || '') === 'concubine' || Number(item.family?.wife_rank) > 1);
    } else if (parsed.entities.rank === 'first') {
        unions = unions.filter((item) => Number(item.family?.wife_rank) === 1 || (unions.length === 1));
    }
    // Vợ cưới sau có hôn thú không gọi là "vợ lẽ".
    const laterWife = unions.length && unions.every((item) => String(item.family?.union_type || '') !== 'concubine') ? 'vợ sau' : 'vợ lẽ';
    const label = parsed.entities.rank === 'secondary' ? laterWife : parsed.entities.rank === 'first' ? 'vợ cả' : spouseWord;
    const list = unions.map((item) => (item.note && item.note !== label
        ? `${relationshipEngine.personName(item.person)} (${item.note})`
        : relationshipEngine.personName(item.person))).join(', ');

    let answer;
    if (!unions.length) {
        answer = `Theo dữ liệu gia phả hiện tại, tôi chưa thấy dữ liệu ${label} của ${targetName}.`;
    } else if (parsed.entities.count) {
        answer = `Theo dữ liệu gia phả hiện tại, ${targetName} có ${unions.length} ${label}: ${list}.`;
    } else {
        answer = `Theo dữ liệu gia phả hiện tại, ${label} của ${targetName} ${unions.length > 1 ? 'gồm' : 'là'}: ${list}.`;
    }
    return {
        success: true,
        intent: parsed.intent,
        answer,
        confidence: parsed.confidence,
        subjectPerson: { id: target.id, name: targetName },
        people: unions.map((item) => ({ id: item.person.id, name: relationshipEngine.personName(item.person), note: item.note })),
    };
}

async function handleFindParents({ res, clanId, currentMemberId, parsed }) {
    if (isSelfReferenceName(parsed.entities.targetName) && !currentMemberId) {
        return {
            success: true,
            intent: parsed.intent,
            answer: needsCurrentPersonAnswer(),
            confidence: 0.2,
            needsPersonSelection: true,
        };
    }
    const target = isSelfReferenceName(parsed.entities.targetName)
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, parsed.intent, parsed.entities.targetName, currentMemberId);
    if (!target && isSelfReferenceName(parsed.entities.targetName)) {
        return {
            success: false,
            intent: parsed.intent,
            answer: 'Tôi chưa xác định được bạn là thành viên nào trong gia phả.',
            confidence: 0,
        };
    }
    if (!target) return null;
    if (parsed.entities.adoptive) { // "Cha nuôi của X là ai?": chỉ cha mẹ nuôi, câu "Cha của X" giữ nguyên
        const subject = isSelfReferenceName(parsed.entities.targetName) ? 'bạn' : relationshipEngine.personName(target);
        return require('./adoptiveParents').adoptiveParentsAnswer({ clanId, parsed, target, subject });
    }
    const parentResult = await relationshipEngine.getParentWithSpouseFallback(target.id, parsed.entities.parentType, { clanId });
    const isSelf = isSelfReferenceName(parsed.entities.targetName);
    const targetName = relationshipEngine.personName(target);
    const { answer, people } = buildParentAnswer({ parentType: parsed.entities.parentType, parentResult, subject: isSelf ? 'bạn' : targetName });
    return {
        success: true,
        intent: parsed.intent,
        answer,
        confidence: parsed.confidence,
        subjectPerson: isSelf ? null : { id: target.id, name: targetName },
        people: people.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
        inferred: false,
        inferredFrom: null,
    };
}

async function handleSelfIdentity({ clanId, currentMemberId, parsed }) {
    const person = await relationshipEngine.getPerson(currentMemberId, { clanId });
    if (!person) {
        return {
            success: false,
            intent: parsed.intent,
            answer: 'Tôi chưa xác định được bạn là thành viên nào trong gia phả.',
            confidence: 0,
        };
    }

    const name = relationshipEngine.personName(person);
    return {
        success: true,
        intent: parsed.intent,
        answer: `Theo ngữ cảnh đăng nhập hiện tại, bạn đang được liên kết với ${name}${person.generation ? `, đời thứ ${person.generation}` : ''}.`,
        confidence: parsed.confidence,
        person: {
            id: person.id,
            name,
            generation: person.generation || null,
            clanId: person.clan_id || clanId,
        },
    };
}

module.exports = { handleListChildren, handleFindSpouse, handleFindParents, handleChildStatus, handleSelfIdentity };
