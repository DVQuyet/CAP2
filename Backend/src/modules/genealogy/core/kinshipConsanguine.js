// Quan hệ cùng huyết thống hoặc quan hệ nuôi giữa hai người, theo tổ tiên chung gần nhất và vai vế của nhánh.
const { MALE, FEMALE } = require('./kinshipGraph');
const {
    genderOf,
    pick,
    descendantTerm,
    collateralTerm,
    ancestorTerm,
    parentSiblingTerm,
    seniorityWord,
    sideOfParent,
    halfSiblingSuffix,
} = require('./kinshipTerms');

// Đường đi từ tổ tiên xuống một người: [tổ tiên, con, cháu, ..., người].
const pathDown = (graph, startId, ancestorId, kind) => {
    const ancestors = graph.ancestorsWithDepth(startId, { kind, maxDepth: 16 });
    const path = [ancestorId];
    let current = ancestorId;
    let guard = 0;
    while (current !== startId && guard < 32) {
        guard += 1;
        const info = ancestors.get(current);
        if (!info) break;
        current = info.via;
        path.push(current);
    }
    return path;
};

// Huyết thống trước, rồi con nuôi/thừa tự, sau cùng mới tính cả con nuôi dưỡng.
const commonAncestry = (graph, sourceId, targetId) => {
    for (const kind of graph.hasFosterLinks ? ['blood', 'kin', 'raised'] : ['blood', 'kin']) {
        const matches = graph.nearestCommonAncestors(sourceId, targetId, { kind, maxDepth: 12 });
        if (!matches.length) continue;
        const best = matches.find((match) => match.branchA && match.branchB) || matches[0];
        // Cùng đời mà chung tổ tiên qua hai nhánh có vai ngược nhau (bên này là anh, bên kia là em): không chọn vai.
        const ranks = new Set(best.depthA > 1 && best.depthA === best.depthB
            ? matches.filter((match) => match.depthA === best.depthA).map((match) => graph.compareSiblingSeniority(match.branchB, match.branchA))
            : []);
        return { ...best, kind, adoptive: kind !== 'blood', mixedRank: ranks.has(1) && ranks.has(-1) };
    }
    return null;
};

// Người được gọi là con cháu của nguồn (dA = 0).
const describeDescendant = (graph, { sourceId, targetId, target, pathB, dB, nuoi, base }) => {
    const firstChild = graph.person(pathB[1]);
    if (dB === 1) {
        const link = graph.parentLinks(targetId).find((item) => graph.parentIdsOfFamily(item.familyId).includes(sourceId));
        const type = link?.childType;
        const label = type === 'heir'
            ? 'con thừa tự'
            : ['adopted', 'foster'].includes(type) ? 'con nuôi' : pick(target, 'con trai', 'con gái', 'con');
        return { ...base, category: 'descendant', label, genealogyLabel: label };
    }
    const term = descendantTerm(dB);
    const lineSide = dB === 2 ? (genderOf(firstChild) === MALE ? ' nội' : genderOf(firstChild) === FEMALE ? ' ngoại' : '') : '';
    const label = `${term}${lineSide}${nuoi}`;
    return {
        ...base,
        category: 'descendant',
        label,
        genealogyLabel: `${label} ${pick(target, 'trai', 'gái', '')}`.trim(),
    };
};

// Anh chị em (dA = dB = 1).
const describeSibling = (graph, { sourceId, targetId, target, seniority, ancestry, result }) => {
    const siblingKind = graph.siblingKind(sourceId, targetId);
    const older = seniority === 'senior';
    const younger = seniority === 'junior';
    let label = older
        ? pick(target, 'anh trai', 'chị gái', 'anh/chị')
        : younger ? pick(target, 'em trai', 'em gái', 'em') : pick(target, 'anh/em trai', 'chị/em gái', 'anh/chị/em');
    if (ancestry.adoptive || siblingKind === 'adoptive') label = `${label.replace(/ (trai|gái)$/u, '')} nuôi`;
    else label = `${label}${halfSiblingSuffix(siblingKind)}`;
    return { ...result, category: 'sibling', siblingKind, label, genealogyLabel: label };
};

const describeAncestorSibling = (graph, { target, branchA, dA, seniority, side, region, nuoi, result }) => {
    // Anh/chị/em của tổ tiên: dA = 2 là anh/chị/em của cha mẹ, dA = 3 là của ông bà...
    const elder = graph.person(branchA);
    const elderParentGender = genderOf(elder);
    const term = parentSiblingTerm(target, elderParentGender, seniority, region);
    if (dA === 2) {
        return {
            ...result,
            category: 'collateral',
            termCore: term,
            label: `${term}${nuoi}`,
            genealogyLabel: `${term} (${pick(target, 'anh/em trai', 'chị/em gái', 'anh chị em')} của ${elderParentGender === FEMALE ? 'mẹ' : 'cha'})`,
        };
    }
    const prefix = dA === 3 ? pick(target, 'ông', 'bà', 'ông/bà') : 'cụ';
    const label = `${prefix} ${term}`;
    return {
        ...result,
        category: 'collateral',
        termCore: term,
        prefix,
        label,
        genealogyLabel: `${label} (anh chị em của ${ancestorTerm(dA - 1, elder, side, region)})`,
    };
};

// Quan hệ cùng huyết thống (hoặc theo quan hệ nuôi khi không có huyết thống).
const describeConsanguine = (graph, sourceId, targetId, region) => {
    const source = graph.person(sourceId);
    const target = graph.person(targetId);
    const ancestry = commonAncestry(graph, sourceId, targetId);
    if (!ancestry) return null;
    const { depthA: dA, depthB: dB, ancestorId, kind } = ancestry;
    const pathA = pathDown(graph, sourceId, ancestorId, kind);
    const pathB = pathDown(graph, targetId, ancestorId, kind);
    const branchA = pathA[1] || null;
    const branchB = pathB[1] || null;
    const parentOnPath = dA >= 1 ? graph.person(pathA[pathA.length - 2]) : null;
    const side = sideOfParent(parentOnPath);
    const nuoi = ancestry.adoptive ? ' nuôi' : '';
    const base = {
        kind: ancestry.adoptive ? 'adoptive' : 'blood',
        depthSource: dA,
        depthTarget: dB,
        relativeGeneration: dB - dA,
        commonAncestorId: ancestorId,
        branchSourceId: branchA,
        branchTargetId: branchB,
        side,
        seniority: null,
    };

    if (dA === 0 && dB === 0) return { ...base, category: 'self', label: 'chính bạn', genealogyLabel: 'chính bạn' };

    if (dA === 0) return describeDescendant(graph, { sourceId, targetId, target, pathB, dB, nuoi, base });

    if (dB === 0) {
        let label = ancestorTerm(dA, target, side, region);
        if (ancestry.adoptive && dA === 1) label = `${label} nuôi`;
        else if (ancestry.adoptive) label = `${label} (theo quan hệ nuôi)`;
        return { ...base, category: 'ancestor', label, genealogyLabel: label };
    }

    const seniority = ancestry.mixedRank ? null : seniorityWord(graph.compareSiblingSeniority(branchB, branchA));
    const result = { ...base, seniority };

    if (dA === 1 && dB === 1) return describeSibling(graph, { sourceId, targetId, target, seniority, ancestry, result });

    if (dA === 1) {
        const label = `${collateralTerm(dB - 1)}${nuoi}`;
        const via = graph.person(branchB);
        return {
            ...result,
            category: 'collateral',
            label,
            genealogyLabel: `${label} (${dB === 2 ? 'con' : 'hậu duệ'} của ${pick(via, 'anh/em trai', 'chị/em gái', 'anh chị em')} bạn)`,
        };
    }

    if (dB === 1) return describeAncestorSibling(graph, { target, branchA, dA, seniority, side, region, nuoi, result });

    if (dA === dB) {
        const label = seniority === 'senior'
            ? pick(target, 'anh họ', 'chị họ', 'anh/chị họ')
            : seniority === 'junior' ? 'em họ' : pick(target, 'anh/em họ', 'chị/em họ', 'anh/chị/em họ');
        const commonName = ancestorTerm(dA, graph.person(ancestorId), null, region).replace(/ (nội|ngoại)$/u, '');
        return {
            ...result,
            category: 'cousin',
            label,
            genealogyLabel: `${label} (chung ${commonName.includes('/') ? 'tổ tiên' : commonName})`,
        };
    }

    if (dA > dB) {
        // Người được gọi cùng đời với tổ tiên `above` bậc của nguồn; xưng hô theo giới tính của tổ tiên đó.
        const above = dA - dB;
        const peer = graph.person(pathA[pathA.length - 1 - above]);
        const term = parentSiblingTerm(target, genderOf(peer), seniority, region);
        const prefix = above === 1 ? null : above === 2 ? pick(target, 'ông', 'bà', 'ông/bà') : 'cụ';
        const label = prefix ? `${prefix} ${term} họ` : `${term} họ`;
        return { ...result, category: 'collateral', termCore: `${term} họ`, prefix, label, genealogyLabel: label };
    }

    const label = `${collateralTerm(dB - dA)} họ`;
    return { ...result, category: 'collateral', label, genealogyLabel: label };
};

module.exports = { describeConsanguine };
