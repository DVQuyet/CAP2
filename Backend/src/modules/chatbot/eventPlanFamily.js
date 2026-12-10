// Con cháu và người chủ trì giỗ theo gia phả, cho kế hoạch giỗ (eventPlanHandler.js). Hàm thuần trên đồ thị
// relationshipEngine.loadClanGraph (đồ thị đã lọc theo quyền người xem): chỉ đếm và lấy tên, không đọc liên hệ.
const { personName } = require('./relationshipEngine');

const CHILD_EDGES = new Set(['son', 'daughter', 'child', 'adopted_son', 'adopted_daughter', 'adopted_child']);
const DEPTH_WORDS = ['con', 'cháu', 'chắt', 'chút', 'chít'];
const MAX_DEPTH = 8;

const isLiving = (person) => Number(person?.is_living) !== 0;
const birthTime = (person) => {
    const time = person?.birth_date ? new Date(person.birth_date).getTime() : NaN;
    return Number.isFinite(time) ? time : null;
};

function childIdsOf(graph, id, { biologicalOnly = false } = {}) {
    const ids = new Set();
    for (const edge of graph.adjacency.get(Number(id)) || []) {
        if (!CHILD_EDGES.has(edge.type)) continue;
        if (biologicalOnly && edge.childType && edge.childType !== 'biological') continue;
        ids.add(Number(edge.to));
    }
    return [...ids];
}

// Con trai trưởng ruột: chỉ một con trai, hoặc mọi con trai đều có ngày sinh để xếp; không xác định được thì null.
function eldestSon(graph, id) {
    const sons = childIdsOf(graph, id, { biologicalOnly: true })
        .map((childId) => graph.people.get(childId))
        .filter((person) => person && Number(person.gender) === 1);
    if (sons.length === 1) return sons[0];
    if (!sons.length || sons.some((person) => birthTime(person) === null)) return null;
    return sons.sort((a, b) => birthTime(a) - birthTime(b))[0];
}

function hostOf(graph, person) {
    const son = eldestSon(graph, person.id);
    if (!son) return null;
    if (isLiving(son)) return { kind: 'son', id: son.id, name: personName(son) };
    const grandson = eldestSon(graph, son.id);
    if (grandson && isLiving(grandson)) return { kind: 'grandson', id: grandson.id, name: personName(grandson), fatherName: personName(son) };
    return null;
}

// { descendants, livingDescendants, byDepth: [['con', 3], ['cháu', 5]], guests, host }
//   guests = con cháu còn sống + vợ/chồng còn sống của họ (dâu, rể), để ước lượng mâm.
function familyCircle(graph, person) {
    const seen = new Set([Number(person.id)]);
    const byDepth = [];
    const living = [];
    let frontier = [Number(person.id)];
    for (let depth = 0; depth < MAX_DEPTH && frontier.length; depth += 1) {
        const next = [];
        frontier.forEach((id) => childIdsOf(graph, id).forEach((childId) => {
            if (seen.has(childId) || !graph.people.has(childId)) return;
            seen.add(childId);
            next.push(childId);
        }));
        if (next.length) byDepth.push([DEPTH_WORDS[Math.min(depth, DEPTH_WORDS.length - 1)], next.length]);
        next.filter((id) => isLiving(graph.people.get(id))).forEach((id) => living.push(id));
        frontier = next;
    }
    const inLaws = new Set();
    living.forEach((id) => (graph.adjacency.get(id) || []).forEach((edge) => {
        const spouse = graph.people.get(Number(edge.to));
        if (edge.type === 'spouse' && spouse && isLiving(spouse) && !seen.has(Number(edge.to))) inLaws.add(Number(edge.to));
    }));
    const merged = byDepth.reduce((list, [word, count]) => {
        const last = list[list.length - 1];
        if (last && last[0] === word) last[1] += count;
        else list.push([word, count]);
        return list;
    }, []);
    return {
        descendants: seen.size - 1,
        livingDescendants: living.length,
        byDepth: merged,
        guests: living.length + inLaws.size,
        host: hostOf(graph, person),
    };
}

module.exports = { familyCircle, eldestSon };
