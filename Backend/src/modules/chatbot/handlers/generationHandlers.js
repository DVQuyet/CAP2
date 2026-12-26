const { resolveNamedPerson, resolveSubjectPerson } = require('../chatbotPeople');
const { formatPeopleList } = require('../chatbotReplies');
const { needsCurrentPersonAnswer } = require('../dataIntentHandlers');
const memberSearch = require('../memberSearchService');
const relationshipEngine = require('../relationshipEngine');
const { selfOrNamedPerson } = require('../selfTarget');
const { peopleOfGeneration, loadVisiblePeople } = require('../visiblePeople');

async function handleFindGeneration({ res, clanId, currentMemberId, parsed }) {
    let person;
    if (parsed.entities.source === 'current_member') {
        if (!currentMemberId) {
            return {
                success: true,
                intent: parsed.intent,
                answer: needsCurrentPersonAnswer(),
                confidence: 0.2,
                needsPersonSelection: true,
            };
        }
        person = await relationshipEngine.getPerson(currentMemberId, { clanId });
    } else {
        const search = await memberSearch.resolvePerson({ clanId, names: parsed.entities.targetName });
        const generations = [...new Set((search.candidates || []).map((item) => item.generation).filter(Boolean))];
        if (search.status === 'ambiguous' && !search.near && generations.length === 1 && search.candidates.every((item) => item.generation)) {
            const name = relationshipEngine.personName(search.candidates[0]);
            return {
                success: true,
                intent: parsed.intent,
                answer: `Theo dữ liệu gia phả hiện tại, có ${search.candidates.length} người tên ${name} và đều thuộc đời thứ ${generations[0]}.`,
                confidence: parsed.confidence,
                people: search.candidates.map((item) => ({ id: item.id, name: relationshipEngine.personName(item), generation: item.generation })),
            };
        }
        person = await resolveNamedPerson(res, clanId, parsed.intent, parsed.entities.targetName, currentMemberId);
        if (!person) return null;
    }

    if (!person) {
        return {
            success: false,
            intent: parsed.intent,
            answer: 'Tôi chưa xác định được thành viên cần tra đời thứ mấy.',
            confidence: 0,
        };
    }

    const generation = person.generation || person.generation_level || null;
    return {
        success: true,
        intent: parsed.intent,
        answer: generation
            ? `Theo dữ liệu gia phả hiện tại, ${relationshipEngine.personName(person)} thuộc đời thứ ${generation}.`
            : `Theo dữ liệu gia phả hiện tại, ${relationshipEngine.personName(person)} chưa có dữ liệu đời/thế hệ.`,
        confidence: generation ? parsed.confidence : 0.5,
        person: { id: person.id, name: relationshipEngine.personName(person), generation },
    };
}

const ANCESTOR_LEVEL_LABELS = ['Cha mẹ', 'Ông bà', 'Cụ', 'Kỵ', 'Cao tổ'];
const ANCESTOR_EDGE_TYPES = new Set(['father', 'mother', 'adopted_parent']);

// Thủy tổ: người đời đầu không có cha mẹ trong cây, ưu tiên người có con cháu; nam đứng trước.
function computeClanFounders(graph) {
    const people = [...graph.people.values()];
    const hasParent = (id) => (graph.adjacency.get(Number(id)) || []).some((edge) => ANCESTOR_EDGE_TYPES.has(edge.type));
    const hasChild = (id) => (graph.adjacency.get(Number(id)) || []).some((edge) => ['son', 'daughter', 'child', 'adopted_son', 'adopted_daughter', 'adopted_child'].includes(edge.type));
    const generations = people.map((person) => Number(person.generation)).filter((value) => Number.isFinite(value) && value > 0);
    const firstGeneration = generations.length ? Math.min(...generations) : null;
    const roots = people.filter((person) => !hasParent(person.id) && (firstGeneration === null || Number(person.generation) === firstGeneration));
    const withDescendants = roots.filter((person) => hasChild(person.id));
    const founders = (withDescendants.length ? withDescendants : roots)
        .sort((a, b) => (Number(a.gender) === 1 ? 0 : 1) - (Number(b.gender) === 1 ? 0 : 1) || Number(a.id) - Number(b.id));
    return { founders, firstGeneration };
}

async function handleClanFounders({ clanId, parsed }) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const { founders, firstGeneration } = computeClanFounders(graph);
    if (!founders.length) {
        return { success: true, intent: parsed.intent, answer: 'Gia phả hiện chưa ghi nhận thủy tổ của dòng họ.', confidence: 0.5, people: [] };
    }
    const main = founders[0];
    const spouseIds = new Set((graph.adjacency.get(Number(main.id)) || []).filter((edge) => edge.type === 'spouse').map((edge) => Number(edge.to)));
    const others = founders.slice(1).filter((person) => !spouseIds.has(Number(person.id)));
    const spouses = founders.slice(1).filter((person) => spouseIds.has(Number(person.id)));
    const generationText = firstGeneration ? ` (đời ${firstGeneration})` : '';
    let answer = `Theo dữ liệu gia phả hiện tại, thủy tổ được ghi nhận${generationText} là ${relationshipEngine.personName(main)}`;
    if (spouses.length) answer += `, ${Number(main.gender) === 2 ? 'chồng' : 'vợ'} là ${formatPeopleList(spouses)}`;
    if (others.length) answer += `; cùng đời đầu còn có ${formatPeopleList(others)}`;
    answer += '.';
    return {
        success: true,
        intent: parsed.intent,
        answer,
        confidence: parsed.confidence || 0.85,
        person: { id: main.id, name: relationshipEngine.personName(main) },
        people: founders.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

// "Nhánh của ông Bình có bao nhiêu người": đếm con cháu (không tính vợ/chồng) của một người.
async function handleDescendantCount({ res, clanId, currentMemberId, parsed }) {
    const { target: person, reply } = await selfOrNamedPerson(resolveNamedPerson, { res, clanId, currentMemberId, parsed });
    if (!person) return reply;
    const name = relationshipEngine.personName(person);
    const seen = new Set([Number(person.id)]);
    let frontier = [Number(person.id)];
    const everyone = [];
    for (let depth = 0; depth < 12 && frontier.length; depth += 1) {
        const next = [];
        for (const id of frontier) {
            for (const child of await relationshipEngine.getChildrenOf(id, { clanId })) {
                if (seen.has(Number(child.id))) continue;
                seen.add(Number(child.id));
                everyone.push(child);
                next.push(Number(child.id));
            }
        }
        frontier = next;
    }
    const subjectPerson = { id: person.id, name };
    const generation = parsed.entities.generation || null;
    const descendants = generation ? everyone.filter((item) => Number(item.generation) === generation) : everyone;
    const group = `con cháu${generation ? ` đời thứ ${generation}` : ''} của ${name}`;
    if (!descendants.length) {
        return { success: true, intent: parsed.intent, answer: `Theo dữ liệu gia phả hiện tại, chưa ghi nhận ${group}.`, confidence: 0.6, subjectPerson, people: [] };
    }
    const male = descendants.filter((item) => Number(item.gender) === 1).length;
    const female = descendants.filter((item) => Number(item.gender) === 2).length;
    return {
        success: true,
        intent: parsed.intent,
        answer: `Theo dữ liệu gia phả hiện tại, ${group} có ${descendants.length} người (${male} nam, ${female} nữ${descendants.length - male - female ? `, ${descendants.length - male - female} chưa rõ giới tính` : ''}): ${formatPeopleList(descendants.slice(0, 15))}${descendants.length > 15 ? ', ...' : ''}.`,
        confidence: parsed.confidence || 0.82,
        subjectPerson,
        people: descendants.slice(0, 15).map((item) => ({ id: item.id, name: relationshipEngine.personName(item) })),
    };
}

// Tổ tiên theo dòng sinh/nhận làm con (không tính cha mẹ kế), nhóm theo đời phía trên.
async function handleListAncestors({ res, clanId, currentMemberId, parsed }) {
    if (parsed.entities?.source === 'clan') return handleClanFounders({ clanId, parsed });
    const subject = await resolveSubjectPerson({ res, clanId, currentMemberId, parsed });
    if (!subject.person) return subject.response;
    const person = subject.person;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const name = relationshipEngine.personName(graph.people.get(Number(person.id)) || person);

    const seen = new Set([Number(person.id)]);
    const levels = [];
    let frontier = [Number(person.id)];
    for (let depth = 0; depth < 12 && frontier.length; depth += 1) {
        const next = [];
        for (const id of frontier) {
            for (const edge of graph.adjacency.get(id) || []) {
                const target = Number(edge.to);
                if (!ANCESTOR_EDGE_TYPES.has(edge.type) || seen.has(target) || !graph.people.has(target)) continue;
                seen.add(target);
                next.push(target);
            }
        }
        if (next.length) levels.push(next);
        frontier = next;
    }

    if (!levels.length) {
        return {
            success: true,
            intent: parsed.intent,
            answer: `Theo dữ liệu gia phả hiện tại, chưa có thông tin tổ tiên của ${name}.`,
            confidence: 0.6,
            person: { id: person.id, name },
            people: [],
        };
    }

    const label = (index) => ANCESTOR_LEVEL_LABELS[index] || `Đời trên thứ ${index + 1}`;
    const lines = levels.map((ids, index) => `${label(index)}: ${formatPeopleList(ids.map((id) => graph.people.get(id)).filter(Boolean))}`);
    const founders = levels[levels.length - 1].map((id) => graph.people.get(id)).filter(Boolean);
    const people = levels.flat().map((id) => graph.people.get(id)).filter(Boolean);
    return {
        success: true,
        intent: parsed.intent,
        answer: `Theo dữ liệu gia phả hiện tại, tổ tiên của ${name} gồm — ${lines.join('; ')}. Người xa nhất được ghi nhận: ${formatPeopleList(founders)}.`,
        confidence: parsed.confidence,
        person: { id: person.id, name },
        people: people.slice(0, 20).map((item) => ({ id: item.id, name: relationshipEngine.personName(item) })),
    };
}

// Những người cùng đời (cùng số đời trong gia phả) với một người.
async function handleSameGeneration({ res, clanId, currentMemberId, parsed }) {
    const subject = await resolveSubjectPerson({ res, clanId, currentMemberId, parsed });
    if (!subject.person) return subject.response;
    const person = subject.person;
    const name = relationshipEngine.personName(person);
    const generation = person.generation || person.generation_level || null;
    if (!generation) {
        return {
            success: true,
            intent: parsed.intent,
            answer: `Theo dữ liệu gia phả hiện tại, ${name} chưa có dữ liệu đời/thế hệ nên chưa tìm được người cùng đời.`,
            confidence: 0.5,
            person: { id: person.id, name },
        };
    }

    // Lấy từ đồ thị theo quyền người hỏi: không kể người bị ẩn khỏi cây với thành viên thường.
    const rows = peopleOfGeneration(await loadVisiblePeople(clanId), generation, person.id);
    const shown = rows.slice(0, 30);
    return {
        success: true,
        intent: parsed.intent,
        answer: shown.length
            ? `Theo dữ liệu gia phả hiện tại, ${name} thuộc đời thứ ${generation}; những người cùng đời${rows.length > 30 ? ' (30 người đầu)' : ''}: ${formatPeopleList(shown)}.`
            : `Theo dữ liệu gia phả hiện tại, ${name} thuộc đời thứ ${generation} và chưa ghi nhận người nào khác cùng đời.`,
        confidence: parsed.confidence,
        person: { id: person.id, name, generation },
        people: shown.map((item) => ({ id: item.id, name: relationshipEngine.personName(item) })),
    };
}

module.exports = {
    computeClanFounders,
    handleFindGeneration,
    handleSameGeneration,
    handleDescendantCount,
    handleListAncestors,
};
