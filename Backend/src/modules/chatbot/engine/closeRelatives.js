// Người thân trực tiếp đọc từ đồ thị: con, vợ/chồng, cha mẹ, hồ sơ một người.
const { loadClanGraph } = require('./clanGraph');
const { toPositiveId, dateTime } = require('./edgeLabels');

const CHILD_EDGE_TYPES = new Set(['son', 'daughter', 'child', 'adopted_son', 'adopted_daughter', 'adopted_child']);

async function getChildrenOf(personId, options = {}) {
    const graph = await loadClanGraph(options.clanId, options);
    const id = toPositiveId(personId);
    const children = [];
    const seen = new Set();

    for (const edge of graph.adjacency.get(id) || []) {
        if (!CHILD_EDGE_TYPES.has(edge.type)) continue;
        if (seen.has(edge.to)) continue;
        seen.add(edge.to);
        const person = graph.people.get(edge.to);
        if (person) children.push(person);
    }

    return children.sort((a, b) => {
        const birthDiff = (dateTime(a.birth_date) || 0) - (dateTime(b.birth_date) || 0);
        if (birthDiff) return birthDiff;
        return Number(a.display_order || a.id) - Number(b.display_order || b.id);
    });
}

async function getSpousesOf(personId, options = {}) {
    const graph = await loadClanGraph(options.clanId, options);
    const id = toPositiveId(personId);
    return (graph.adjacency.get(id) || [])
        .filter((edge) => edge.type === 'spouse')
        .map((edge) => graph.people.get(edge.to))
        .filter(Boolean);
}

async function getParentsOf(personId, options = {}) {
    const graph = await loadClanGraph(options.clanId, options);
    const id = toPositiveId(personId);
    const parents = { father: null, mother: null };
    for (const edge of graph.adjacency.get(id) || []) {
        if (edge.type === 'father') parents.father = graph.people.get(edge.to) || null;
        if (edge.type === 'mother') parents.mother = graph.people.get(edge.to) || null;
    }
    return parents;
}

// Cha/mẹ đúng như gia phả ghi. Khi chỉ hỏi một bên mà hồ sơ chưa ghi bên đó, trả thêm bên đã ghi và vợ/chồng
// của họ làm dữ kiện tham khảo; KHÔNG gán người đó làm cha/mẹ (có thể là vợ/chồng khác hoặc quan hệ bị ẩn theo quyền).
async function getParentWithSpouseFallback(personId, parentType, options = {}) {
    const parents = await getParentsOf(personId, options);
    const missingRole = parentType === 'mother' || parentType === 'father' ? parentType : null;
    const knownParentRole = missingRole === 'mother' ? 'father' : 'mother';
    const knownParent = missingRole && !parents[missingRole] ? parents[knownParentRole] : null;
    if (!knownParent) return { parents, inferred: false };
    const knownParentSpouses = await getSpousesOf(knownParent.id, options);
    return { parents, inferred: false, missingRole, knownParent, knownParentRole, knownParentSpouses };
}

async function getPerson(personId, options = {}) {
    const graph = await loadClanGraph(options.clanId, options);
    return graph.people.get(Number(personId)) || null;
}

module.exports = { getChildrenOf, getSpousesOf, getParentsOf, getParentWithSpouseFallback, getPerson };
