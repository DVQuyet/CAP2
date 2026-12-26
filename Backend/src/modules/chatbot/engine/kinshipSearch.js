// Tìm người theo xưng hô ("chú của X") và đi theo chuỗi xưng hô ("em trai của cha tôi").
const { pathMatchesKinship } = require('../vietnameseKinshipRules');
const { describeKinship } = require('../../genealogy/core');
const { matchKinshipLabel } = require('../kinshipTermService');
const { getKinOrderContext, filterByKinOrder } = require('../kinshipBirthOrder');
const { loadClanGraph } = require('./clanGraph');
const { DEFAULT_MAX_DEPTH, buildRelationshipResult } = require('./relationshipPaths');
const { toPositiveId, personName, dateTime } = require('./edgeLabels');

async function findPeopleByKinship(sourcePersonId, kinshipTerm, options = {}) {
    const clanId = toPositiveId(options.clanId);
    const sourceId = toPositiveId(sourcePersonId);
    const maxDepth = Number(options.maxDepth || DEFAULT_MAX_DEPTH);
    const graph = await loadClanGraph(clanId, options);

    if (!graph.people.has(sourceId)) return [];

    const results = [];
    const queue = [{ id: sourceId, path: [], edges: [] }];
    const visited = new Set([sourceId]);

    for (let cursor = 0; cursor < queue.length; cursor += 1) {
        const current = queue[cursor];
        if (current.path.length >= maxDepth) continue;

        for (const edge of graph.adjacency.get(current.id) || []) {
            if (visited.has(edge.to)) continue;
            const nextPath = [...current.path, edge.type];
            const nextEdges = [...current.edges, edge];
            const targetPerson = graph.people.get(edge.to);
            if (pathMatchesKinship(nextPath, kinshipTerm, { sourcePerson: graph.people.get(sourceId), targetPerson })) {
                results.push(buildRelationshipResult(graph, sourceId, edge.to, nextPath, nextEdges));
            }
            visited.add(edge.to);
            queue.push({ id: edge.to, path: nextPath, edges: nextEdges });
        }
    }

    return results.sort((a, b) => a.depth - b.depth || String(a.targetName).localeCompare(String(b.targetName), 'vi'));
}

// "Ai là <xưng hô> của X": gán nhãn cho từng người trong phạm vi bằng describeKinship rồi so khớp
// nguyên nhãn có dấu (kinshipTermService), không so chuỗi con trên nhãn đã bỏ dấu như pathMatchesKinship.
async function findPeopleByKinshipTerm(sourcePersonId, termKey, options = {}) {
    const clanId = toPositiveId(options.clanId);
    const sourceId = toPositiveId(sourcePersonId);
    const graph = await loadClanGraph(clanId, options);
    if (!graph.kinship || !graph.people.has(sourceId)) return [];

    // Chỉ xét người nối được với người gốc trong phạm vi vài bước (đủ cho mọi xưng hô thông dụng).
    const maxDepth = Number(options.maxDepth || 10);
    const reachable = new Map([[sourceId, 0]]);
    const queue = [sourceId];
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
        const currentId = queue[cursor];
        const depth = reachable.get(currentId);
        if (depth >= maxDepth) continue;
        for (const edge of graph.adjacency.get(currentId) || []) {
            if (reachable.has(edge.to)) continue;
            reachable.set(edge.to, depth + 1);
            queue.push(edge.to);
        }
    }

    const matches = [];
    for (const [personId] of reachable) {
        if (personId === sourceId) continue;
        const structural = describeKinship(graph.kinship, sourceId, personId, { region: graph.region, inLaw: false });
        const person = graph.people.get(personId);
        const match = matchKinshipLabel(structural, termKey, person?.gender);
        if (!person || !match) continue;
        matches.push({
            person,
            id: personId,
            name: personName(person),
            label: structural.label,
            uncertain: match.uncertain,
            category: structural.category || null,
            kind: structural.kind || null,
            siblingKind: structural.siblingKind || null,
            relativeGeneration: Number(structural.relativeGeneration || 0),
        });
    }

    // Câu có thứ bậc ("chú út", "thím ba"): chỉ giữ đúng người theo thứ tự anh chị em (kinshipBirthOrder).
    const ordering = options.skipKinOrder ? null : getKinOrderContext();
    const filtered = ordering?.order
        ? filterByKinOrder(graph, termKey, matches, ordering.order, { interp: ordering.interp, pinnedId: ordering.pinnedId })
        : matches;

    return filtered.sort((a, b) => a.relativeGeneration - b.relativeGeneration
        || (dateTime(a.person.birth_date) ?? 9e15) - (dateTime(b.person.birth_date) ?? 9e15)
        || a.id - b.id);
}

// "em trai của cha tôi", "con của vợ của X": đi từng bước bằng findPeopleByKinshipTerm (theo nhãn describeKinship),
// nên anh em cùng cha khác mẹ, thứ bậc theo năm sinh, con nuôi... được tính như câu hỏi một từ.
// termKeys theo thứ tự từ người gốc đi ra. Trả { ok, ids, last } (last: kết quả bước cuối kèm nhãn).
async function resolveKinshipChain(sourcePersonId, termKeys = [], options = {}) {
    let current = [toPositiveId(sourcePersonId)].filter(Boolean);
    let last = [];
    for (const key of termKeys) {
        const next = new Map();
        for (const personId of current) {
            const matches = await findPeopleByKinshipTerm(personId, key, options);
            for (const match of matches) if (!next.has(match.id)) next.set(match.id, match);
        }
        last = [...next.values()];
        current = last.map((item) => item.id);
        if (!current.length) return { ok: false, ids: [], last: [] };
    }
    return { ok: current.length > 0, ids: current, last };
}

module.exports = { findPeopleByKinship, findPeopleByKinshipTerm, resolveKinshipChain };
