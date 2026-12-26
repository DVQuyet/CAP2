// Tìm đường quan hệ giữa hai người trên đồ thị và dựng kết quả kèm xưng hô, bằng chứng.
const { describeRelationshipPath, relationshipKeyFromPath } = require('../vietnameseKinshipRules');
const { pickBestRelationshipPath, scorePath } = require('../relationshipPathRanker');
const { buildRelationshipEvidence } = require('../relationshipEvidenceService');
const { describeKinship } = require('../../genealogy/core');
const { pathCache, loadClanGraph } = require('./clanGraph');
const { toPositiveId, personName, reversePath } = require('./edgeLabels');

const DEFAULT_MAX_DEPTH = Number(process.env.CHATBOT_RELATIONSHIP_MAX_DEPTH || 8);
const DEFAULT_CANDIDATE_LIMIT = Number(process.env.CHATBOT_RELATIONSHIP_CANDIDATE_LIMIT || 8);

function buildRelationshipResult(graph, sourceId, targetId, path, edges, pathNodes = []) {
    const sourcePerson = graph.people.get(Number(sourceId));
    const targetPerson = graph.people.get(Number(targetId));
    const pathLabel = describeRelationshipPath(path, { sourcePerson, targetPerson, edges });
    const structural = graph.kinship && Number(sourceId) !== Number(targetId)
        ? describeKinship(graph.kinship, sourceId, targetId, { region: graph.region })
        : null;
    const relationshipLabel = structural?.label || pathLabel;
    const normalizedPathNodes = Array.isArray(pathNodes) && pathNodes.length
        ? pathNodes
        : [Number(sourceId), ...(edges || []).map((edge) => Number(edge.to)).filter((id) => Number.isFinite(id))];

    return {
        sourcePerson,
        targetPerson,
        sourceName: personName(sourcePerson),
        targetName: personName(targetPerson),
        relationshipPath: path,
        relationshipKey: relationshipKeyFromPath(path),
        relationshipLabel,
        pathLabel,
        genealogyLabel: structural?.genealogyLabel || null,
        kinshipCategory: structural?.category || null,
        kinshipKind: structural?.kind || null,
        depth: path.length,
        pathScore: scorePath(path),
        pathNodes: normalizedPathNodes,
        pathPeople: normalizedPathNodes.map((id) => ({ id, name: personName(graph.people.get(Number(id))) })),
        evidence: buildRelationshipEvidence({
            sourcePerson,
            targetPerson,
            relationshipPath: path,
            pathNodes: normalizedPathNodes,
            peopleById: graph.people,
            edges,
            relationshipLabel,
        }),
        confidence: structural?.confidence ?? (path.length <= 3 ? 0.94 : Math.max(0.62, 0.9 - path.length * 0.04)),
        edges,
    };
}

// Đi thêm một bước từ frontier; gặp phía kia thì ghi điểm gặp. Đủ candidateLimit điểm gặp thì dừng ngay.
function expandFrontier(graph, { frontier, ownVisited, otherVisited }, { maxDepth, candidateLimit }) {
    const nextFrontier = [];
    const met = [];
    for (const currentId of frontier) {
        const state = ownVisited.get(currentId);
        if (!state || state.path.length >= maxDepth) continue;
        for (const edge of graph.adjacency.get(currentId) || []) {
            if (ownVisited.has(edge.to)) continue;
            ownVisited.set(edge.to, {
                id: edge.to,
                path: [...state.path, edge.type],
                edges: [...state.edges, edge],
                nodes: [...state.nodes, edge.to],
            });
            if (otherVisited.has(edge.to)) {
                met.push(edge.to);
                if (met.length >= candidateLimit) return { nextFrontier, met };
            }
            nextFrontier.push(edge.to);
        }
    }
    return { nextFrontier, met };
}

// Tìm từ hai đầu, trả các đường ứng viên nối sourceId với targetId (rỗng khi không nối được trong maxDepth bước).
function collectCandidatePaths(graph, sourceId, targetId, { maxDepth, candidateLimit }) {
    const forward = new Map([[sourceId, { id: sourceId, path: [], edges: [], nodes: [sourceId] }]]);
    const backward = new Map([[targetId, { id: targetId, path: [], edges: [], nodes: [targetId] }]]);
    let forwardFrontier = [sourceId];
    let backwardFrontier = [targetId];
    const candidates = [];

    const buildCandidate = (metAt) => {
        const fromSource = forward.get(metAt);
        const fromTarget = backward.get(metAt);
        if (!fromSource || !fromTarget) return null;
        const reversedBackwardPath = reversePath(fromTarget.path, graph, sourceId, targetId, fromTarget.edges);
        return {
            path: [...fromSource.path, ...reversedBackwardPath],
            edges: [...fromSource.edges, ...[...fromTarget.edges].reverse()],
            pathNodes: [...fromSource.nodes, ...[...fromTarget.nodes].reverse().slice(1)],
        };
    };

    for (let depth = 0; depth < maxDepth && (forwardFrontier.length || backwardFrontier.length); depth += 1) {
        const expandForward = forwardFrontier.length <= backwardFrontier.length;
        const result = expandFrontier(graph, expandForward
            ? { frontier: forwardFrontier, ownVisited: forward, otherVisited: backward }
            : { frontier: backwardFrontier, ownVisited: backward, otherVisited: forward }, { maxDepth, candidateLimit });

        for (const metAt of result.met) {
            const candidate = buildCandidate(metAt);
            if (candidate) candidates.push(candidate);
            if (candidates.length >= candidateLimit) return candidates;
        }

        if (expandForward) forwardFrontier = result.nextFrontier;
        else backwardFrontier = result.nextFrontier;
    }
    return candidates;
}

async function findRelationship(sourcePersonId, targetPersonId, options = {}) {
    const clanId = toPositiveId(options.clanId);
    const sourceId = toPositiveId(sourcePersonId);
    const targetId = toPositiveId(targetPersonId);
    const maxDepth = Number(options.maxDepth || DEFAULT_MAX_DEPTH);
    const candidateLimit = Math.max(1, Number(options.candidateLimit || DEFAULT_CANDIDATE_LIMIT));

    if (!clanId || !sourceId || !targetId) {
        return { found: false, reason: 'INVALID_INPUT' };
    }

    const graph = await loadClanGraph(clanId, options);
    const cacheKey = `${clanId}:${graph.tier || 'all'}:${graph.graphVersion}:${sourceId}:${targetId}:${maxDepth}:${candidateLimit}`;
    const cachedPath = pathCache.get(cacheKey);
    if (cachedPath) return cachedPath;

    if (!graph.people.has(sourceId) || !graph.people.has(targetId)) {
        return { found: false, reason: 'PERSON_NOT_IN_CLAN' };
    }

    const remember = (result) => {
        pathCache.set(cacheKey, result);
        return result;
    };
    if (sourceId === targetId) {
        return remember({ found: true, ...buildRelationshipResult(graph, sourceId, targetId, [], [], [sourceId]) });
    }

    const candidates = collectCandidatePaths(graph, sourceId, targetId, { maxDepth, candidateLimit });
    if (candidates.length) {
        const best = pickBestRelationshipPath(candidates);
        return remember({
            found: true,
            ...buildRelationshipResult(graph, sourceId, targetId, best.path, best.edges, best.pathNodes),
            candidateCount: candidates.length,
        });
    }

    return remember({
        found: false,
        reason: 'NO_PATH',
        sourcePerson: graph.people.get(sourceId),
        targetPerson: graph.people.get(targetId),
        sourceName: personName(graph.people.get(sourceId)),
        targetName: personName(graph.people.get(targetId)),
    });
}

module.exports = { DEFAULT_MAX_DEPTH, buildRelationshipResult, findRelationship };
