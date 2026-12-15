// Chỉ đọc các quan hệ còn thấy trên đồ thị. Thiếu bản ghi không có nghĩa là độc thân.
const { personName, getChildrenOf } = require('./relationshipEngine');

async function childMatches(id, clanId) {
    const people = await getChildrenOf(id, { clanId });
    return { ok: true, last: people.map((person) => ({ person, id: person.id, label: 'con' })) };
}

const STATUS = {
    divorced: 'đã ly hôn',
    separated: 'đã ly thân',
    widowed: 'đã góa',
    annulled: 'hôn nhân đã hủy',
    unknown: 'chưa rõ tình trạng hiện tại',
};

function describeUnion(family, partner) {
    const name = personName(partner);
    if (family.union_type === 'cohabitation') return `ghi nhận chung sống với ${name}`;
    if (family.union_type === 'concubine') return `ghi nhận quan hệ thiếp với ${name}`;
    if (family.union_type !== 'marriage') return `chưa rõ loại quan hệ với ${name}`;
    const note = STATUS[family.relationship_status] || (family.ended_at ? 'đã kết thúc' : '');
    return `đã kết hôn với ${name}${note ? ` (${note})` : ''}`;
}

function describeMarriages(graph, base, label, descendants, matches) {
    const people = new Map();
    const relations = new Map(matches.map((match) => [Number(match.id), match]));
    const remember = (person) => people.set(Number(person.id), { id: person.id, name: personName(person) });
    const lines = descendants.map((person) => {
        remember(person);
        const unions = [];
        for (const edge of graph.adjacency.get(Number(person.id)) || []) {
            if (edge.type !== 'spouse') continue;
            const family = graph.families.get(Number(edge.familyId));
            const partner = graph.people.get(Number(edge.to));
            if (!family || !partner) continue;
            remember(partner);
            unions.push(describeUnion(family, partner));
        }
        const match = relations.get(Number(person.id));
        const kin = match.category === 'collateral' ? 'cháu bên nhánh khác' : match.label;
        const note = kin && kin !== 'con' ? ` (${kin})` : '';
        return `- ${personName(person)}${note}: ${unions.join(', ') || 'gia phả chưa ghi nhận hôn nhân'}.`;
    });
    return {
        success: true,
        intent: 'relationship_expression',
        confidence: 0.84,
        source: 'database',
        sourcePerson: { id: base.id, name: personName(base) },
        answer: `Tình trạng hôn nhân của các ${label} của ${personName(base)} theo gia phả:\n${lines.join('\n')}`,
        people: [...people.values()],
    };
}

module.exports = { describeMarriages, childMatches };
