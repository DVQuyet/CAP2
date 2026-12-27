const repo = require('./gedcomImport.repository');
const { GedcomError } = require('./gedcomParser');

const pair = (a, b) => [a || 0, b || 0].sort((x, y) => x - y).join(':');

function addEdge(graph, parent, child) {
    if (!graph.has(parent)) graph.set(parent, new Set());
    graph.get(parent).add(child);
}

function reaches(graph, from, target) {
    const pending = [from];
    const seen = new Set();
    while (pending.length) {
        const id = pending.pop();
        if (id === target) return true;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const child of graph.get(id) || []) pending.push(child);
    }
    return false;
}

async function writeFamilies(conn, clanId, families, ids, snapshot, result) {
    const graph = new Map();
    // Khóa cặp trong DB không phân biệt vai trò, nên phải đối chiếu lại trước khi dùng hộ cũ.
    const byPair = new Map(snapshot.families.map(f => [pair(f.father_id, f.mother_id), f]));
    const importedPairs = new Map();
    const byId = new Map(snapshot.families.map(f => [f.id, f]));
    const lastOrder = new Map();
    const links = new Set(), pending = [];
    const birthFamily = new Map(); // người -> gia đình cha mẹ ruột
    for (const child of snapshot.children) {
        const family = byId.get(child.family_id);
        lastOrder.set(family.id, Math.max(lastOrder.get(family.id) || 0, Number(child.sort_order) || 0));
        links.add(child.family_id + ':' + child.person_id);
        if ((child.child_type || 'biological') === 'biological') birthFamily.set(child.person_id, child.family_id);
        for (const parent of [family.father_id, family.mother_id].filter(Boolean)) addEdge(graph, parent, child.person_id);
    }
    for (const family of families) {
        const father = ids.get(family.husbandRef) ?? null;
        const mother = ids.get(family.wifeRef) ?? null;
        if (!father && !mother && (family.husbandRef != null || family.wifeRef != null ||
            !family.children.some(ref => ids.has(ref)))) continue;
        if (father && father === mother) throw new GedcomError('INVALID_FAMILY', 'Hai vai trò cha mẹ trỏ đến cùng một người.', family.line);
        const key = pair(father, mother);
        const existing = byPair.get(key);
        let familyId = existing?.id;
        if (familyId && !father && !mother) {
            throw new GedcomError('INVALID_FAMILY', 'Không thể phân biệt hai gia đình cùng thiếu cha mẹ.', family.line);
        }
        if (existing && (Number(existing.father_id || 0) !== Number(father) ||
            Number(existing.mother_id || 0) !== Number(mother))) {
            throw new GedcomError('INVALID_FAMILY', `Sai vai trò cha mẹ trong ${family.importRef} so với gia đình đã ghi.`, family.line);
        }
        // Hai FAM khác nhau có thể trùng cặp sau khi gộp người. Dùng lại hộ sẽ mất ngày cưới của hộ sau.
        const previous = importedPairs.get(key);
        if (previous) {
            const message = father && mother
                ? `Hai hộ ${previous} và ${family.importRef} cùng cặp cha mẹ. Kiểm tra lại tệp và lựa chọn gộp người.`
                : `Không thể phân biệt ${previous} và ${family.importRef} khi chỉ còn cùng một phụ huynh. Kiểm tra lại người bị bỏ qua hoặc thiếu.`;
            throw new GedcomError('INVALID_FAMILY', message, family.line);
        }
        importedPairs.set(key, family.importRef);
        if (!familyId) {
            familyId = await repo.insertFamily(conn, clanId, father, mother, family);
            byPair.set(key, { id: familyId, father_id: father, mother_id: mother });
            result.created.families++;
        }
        for (const ref of family.children) {
            const child = ids.get(ref);
            const link = familyId + ':' + child;
            if (!child || links.has(link)) continue;
            if (birthFamily.has(child)) {
                throw new GedcomError('INVALID_FAMILY', 'Một người trong tệp đã có cha mẹ ruột ở gia đình khác.', family.line);
            }
            birthFamily.set(child, familyId);
            for (const parent of [father, mother].filter(Boolean)) {
                if (reaches(graph, child, parent)) throw new GedcomError('ANCESTRY_CYCLE', 'Quan hệ tạo vòng tổ tiên.', family.line);
                addEdge(graph, parent, child);
            }
            const order = (lastOrder.get(familyId) || 0) + 1;
            lastOrder.set(familyId, order);
            pending.push([familyId, child, order]);
            links.add(link);
            result.created.children++;
        }
    }
    await repo.insertChildren(conn, pending);
}
module.exports = { writeFamilies };
