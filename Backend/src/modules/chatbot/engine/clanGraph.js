// Dựng và giữ đồ thị quan hệ của một dòng họ theo mức quyền xem; bộ nhớ đệm và phiên bản dữ liệu.
const db = require('../../../config/db');
const { createCache } = require('../../../platform/cache');
const { readClanRows } = require('../clanGraphRows');
const { buildKinshipGraph, normalizePolicy } = require('../../genealogy/core');
const { applyFamilyVisibility } = require('../../genealogy/treeVisibility');
const graphVersion = require('../graphVersion');
const { currentTier } = require('./viewerTier');
const {
    BLOOD_TYPES,
    toPositiveId,
    compareSiblingOrder,
    siblingEdgeLabel,
    typedChildEdgeLabel,
    parentEdgeLabel,
} = require('./edgeLabels');

const GRAPH_TTL_MS = Number(process.env.CHATBOT_GRAPH_CACHE_TTL_MS || 120000);
const PATH_TTL_MS = Number(process.env.CHATBOT_PATH_CACHE_TTL_MS || 300000);
const MAX_GRAPH_CACHE_SIZE = Number(process.env.CHATBOT_GRAPH_CACHE_MAX_SIZE || 100);
const MAX_PATH_CACHE_SIZE = Number(process.env.CHATBOT_PATH_CACHE_MAX_SIZE || 5000);
const MAX_SIBLING_PAIR_MATERIALIZATION = Number(process.env.CHATBOT_MAX_SIBLING_PAIR_MATERIALIZATION || 300);
const MAX_HALF_SIBLING_PAIR_MATERIALIZATION = Number(process.env.CHATBOT_MAX_HALF_SIBLING_PAIR_MATERIALIZATION || 5000);

const graphCache = createCache('chatbot.graph', { max: MAX_GRAPH_CACHE_SIZE, ttlMs: GRAPH_TTL_MS });
const pathCache = createCache('chatbot.path', { max: MAX_PATH_CACHE_SIZE, ttlMs: PATH_TTL_MS });
const tableCache = createCache('chatbot.engine.tableExists', { max: 200 });

async function tableExists(tableName) {
    if (tableCache.has(tableName)) return tableCache.get(tableName);
    const [rows] = await db.query(
        `
        SELECT 1 FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = ?
        LIMIT 1
        `,
        [tableName]
    );
    const exists = rows.length > 0;
    tableCache.set(tableName, exists);
    return exists;
}

// Phiên bản tính từ dữ liệu cây (graphVersion.js), không phụ thuộc trigger: TiDB không có trigger.
const getGraphVersion = (clanId) => graphVersion.getGraphVersion(clanId);

async function bumpGraphVersion(clanId) {
    if (!(await tableExists('family_graph_versions'))) return;
    await db.query(
        `
        INSERT INTO family_graph_versions (clan_id, graph_version)
        VALUES (?, 2)
        ON DUPLICATE KEY UPDATE graph_version = graph_version + 1
        `,
        [clanId]
    );
    clearClanCache(clanId);
}

function addEdge(adjacency, fromId, edge) {
    if (!fromId || !edge?.to) return;
    if (!adjacency.has(fromId)) adjacency.set(fromId, []);
    const list = adjacency.get(fromId);
    const duplicate = list.some((item) => item.to === edge.to && item.type === edge.type);
    if (!duplicate) list.push({ ...edge, from: fromId });
}

async function loadClanGraph(clanId, options = {}) {
    const normalizedClanId = toPositiveId(clanId);
    if (!normalizedClanId) throw new Error('clanId không hợp lệ');

    const tier = options.tier || currentTier();
    const cacheKey = `${normalizedClanId}:${tier}`;
    const graphVersion = await getGraphVersion(normalizedClanId);
    const cached = graphCache.get(cacheKey);
    if (!options.forceRefresh && cached && Number(cached.graphVersion || 1) === graphVersion) {
        return cached;
    }
    if (cached && Number(cached.graphVersion || 1) !== graphVersion) {
        clearClanCache(normalizedClanId);
    }

    // Đồ thị tier kia vừa dựng cùng phiên bản thì dùng lại dữ liệu thô của nó, không đọc DB lần nữa.
    const sibling = options.forceRefresh ? null : graphCache.get(`${normalizedClanId}:${tier === 'public' ? 'all' : 'public'}`);
    const shared = sibling && Number(sibling.graphVersion || 1) === graphVersion ? sibling : null;
    const source = shared ? shared.source : await readClanRows(normalizedClanId);
    let { people: peopleRows, families: familyRows, children: childRows } = source;
    if (tier === 'public') {
        ({ people: peopleRows, families: familyRows, children: childRows } = applyFamilyVisibility(
            { people: peopleRows, families: familyRows, children: childRows },
            { role_id: 3 }
        ));
    }

    const people = new Map(peopleRows.map((person) => [Number(person.id), person]));
    const families = new Map(familyRows.map((family) => [Number(family.id), family]));
    const childrenByFamily = new Map();
    const parentFamiliesByChild = new Map();

    for (const child of childRows) {
        const familyId = Number(child.family_id);
        const personId = Number(child.person_id);
        if (!childrenByFamily.has(familyId)) childrenByFamily.set(familyId, []);
        childrenByFamily.get(familyId).push(child);
        if (!parentFamiliesByChild.has(personId)) parentFamiliesByChild.set(personId, []);
        parentFamiliesByChild.get(personId).push(familyId);
    }

    const adjacency = new Map();

    for (const family of familyRows) {
        const fatherId = toPositiveId(family.father_id);
        const motherId = toPositiveId(family.mother_id);
        const familyId = Number(family.id);
        const children = (childrenByFamily.get(familyId) || [])
            .map((child) => ({
                child,
                person: people.get(Number(child.person_id)),
            }))
            .filter((item) => item.person);

        if (fatherId && motherId && people.has(fatherId) && people.has(motherId)) {
            addEdge(adjacency, fatherId, { to: motherId, type: 'spouse', familyId });
            addEdge(adjacency, motherId, { to: fatherId, type: 'spouse', familyId });
        }

        for (const item of children) {
            const childId = Number(item.person.id);
            if (fatherId && people.has(fatherId)) {
                addEdge(adjacency, childId, { to: fatherId, type: parentEdgeLabel('father', item.child.child_type), familyId, childType: item.child.child_type || 'biological' });
                addEdge(adjacency, fatherId, { to: childId, type: typedChildEdgeLabel(item.person, item.child.child_type), familyId, childType: item.child.child_type || 'biological' });
            }
            if (motherId && people.has(motherId)) {
                addEdge(adjacency, childId, { to: motherId, type: parentEdgeLabel('mother', item.child.child_type), familyId, childType: item.child.child_type || 'biological' });
                addEdge(adjacency, motherId, { to: childId, type: typedChildEdgeLabel(item.person, item.child.child_type), familyId, childType: item.child.child_type || 'biological' });
            }
        }

        const sortedChildren = [...children].sort(compareSiblingOrder);
        if (sortedChildren.length <= MAX_SIBLING_PAIR_MATERIALIZATION) {
            for (let i = 0; i < sortedChildren.length; i += 1) {
                for (let j = i + 1; j < sortedChildren.length; j += 1) {
                    const older = sortedChildren[i].person;
                    const younger = sortedChildren[j].person;
                    const olderId = Number(older.id);
                    const youngerId = Number(younger.id);
                    addEdge(adjacency, youngerId, {
                        to: olderId,
                        type: siblingEdgeLabel(younger, older, 1),
                        familyId,
                    });
                    addEdge(adjacency, olderId, {
                        to: youngerId,
                        type: siblingEdgeLabel(older, younger, -1),
                        familyId,
                    });
                }
            }
        } else {
            // TODO: Replace pair materialization with lazy sibling expansion for very large families.
        }
    }

    // Anh chị em cùng cha khác mẹ / cùng mẹ khác cha: xét gia đình cha mẹ ruột của mỗi người.
    const childParentKeys = new Map();
    for (const child of childRows) {
        const childId = Number(child.person_id);
        if (childParentKeys.has(childId) || !people.has(childId)) continue;
        if (!BLOOD_TYPES.has(String(child.child_type || '').toLowerCase())) continue;
        const family = families.get(Number(child.family_id));
        if (!family) continue;
        childParentKeys.set(childId, {
            fatherId: toPositiveId(family.father_id),
            motherId: toPositiveId(family.mother_id),
        });
    }
    // Gom theo cha / theo mẹ rồi mới ghép cặp trong từng nhóm: không còn quét mọi cặp O(n^2)
    // trên toàn dòng họ, chỉ những người thật sự chung một phía cha hoặc mẹ mới được xét.
    const groupBy = (keyOf) => {
        const groups = new Map();
        for (const [childId, keys] of childParentKeys.entries()) {
            const key = keyOf(keys);
            if (!key) continue;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(childId);
        }
        return groups;
    };
    const addHalfSiblingEdges = (groups) => {
        for (const members of groups.values()) {
            if (members.length < 2 || members.length > MAX_HALF_SIBLING_PAIR_MATERIALIZATION) continue;
            for (let i = 0; i < members.length; i += 1) {
                for (let j = i + 1; j < members.length; j += 1) {
                    const a = childParentKeys.get(members[i]);
                    const b = childParentKeys.get(members[j]);
                    const sameFather = a.fatherId && b.fatherId && a.fatherId === b.fatherId;
                    const sameMother = a.motherId && b.motherId && a.motherId === b.motherId;
                    // Cùng cả cha lẫn mẹ là anh chị em ruột, đã có cạnh riêng ở trên.
                    if (sameFather && sameMother) continue;
                    addEdge(adjacency, members[i], { to: members[j], type: 'half_sibling' });
                    addEdge(adjacency, members[j], { to: members[i], type: 'half_sibling' });
                }
            }
        }
    };
    addHalfSiblingEdges(groupBy((keys) => keys.fatherId));
    addHalfSiblingEdges(groupBy((keys) => keys.motherId));

    const graph = {
        clanId: normalizedClanId,
        people,
        families,
        childrenByFamily,
        parentFamiliesByChild,
        adjacency,
        graphVersion,
        tier,
        // Đồ thị cấu trúc để xưng hô theo tổ tiên chung, vai vế, nội/ngoại, thông gia.
        kinship: buildKinshipGraph({ people: peopleRows, families: familyRows, children: childRows }),
        region: shared ? shared.region : await loadClanKinshipRegion(normalizedClanId),
        source,
        loadedAt: new Date(),
    };

    graphCache.set(cacheKey, graph);

    return graph;
}

async function loadClanKinshipRegion(clanId) {
    try {
        const [rows] = await db.query('SELECT genealogy_policy FROM clans WHERE id = ? LIMIT 1', [clanId]);
        const raw = rows[0]?.genealogy_policy;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw || {};
        return normalizePolicy(parsed).region;
    } catch (_) {
        return normalizePolicy({}).region;
    }
}

function clearClanCache(clanId) {
    const normalizedClanId = toPositiveId(clanId);
    if (!normalizedClanId) return;
    graphCache.delete(`${normalizedClanId}:all`);
    graphCache.delete(`${normalizedClanId}:public`);
    graphVersion.forgetGraphVersion(normalizedClanId);
    pathCache.deleteWhere((key) => key.startsWith(`${normalizedClanId}:`));
}

module.exports = { pathCache, loadClanGraph, clearClanCache, bumpGraphVersion };
