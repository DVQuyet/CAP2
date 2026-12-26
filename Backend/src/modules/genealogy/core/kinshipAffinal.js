// Quan hệ qua hôn nhân: dâu/rể, cha mẹ kế, họ hàng của vợ/chồng, anh em cột chèo.
const { MALE, FEMALE } = require('./kinshipGraph');
const { labelOf, unionInterval } = require('./relationRules');
const { genderOf, pick, descendantTerm, collateralTerm, parentSiblingSpouseTerm, seniorityWord } = require('./kinshipTerms');
const { describeConsanguine } = require('./kinshipConsanguine');

// Vợ/chồng của một người họ hàng R (R có quan hệ huyết thống `rel` với nguồn).
const affinalFromRelative = (graph, sourceId, target, relative, rel, region) => {
    const isWife = genderOf(target) === FEMALE;
    const isHusband = genderOf(target) === MALE;
    const inLawWord = isWife ? 'dâu' : isHusband ? 'rể' : 'dâu/rể';

    if (rel.category === 'descendant') {
        const term = descendantTerm(rel.depthTarget);
        return `${term} ${inLawWord}`;
    }
    if (rel.category === 'collateral' && rel.relativeGeneration > 0) {
        return `${collateralTerm(rel.relativeGeneration)} ${inLawWord}${rel.depthSource === 1 ? '' : ' họ'}`;
    }
    if (rel.category === 'sibling' || rel.category === 'cousin') {
        const suffix = rel.category === 'cousin' ? ' họ' : '';
        if (rel.seniority === 'senior') return `${isWife ? 'chị dâu' : isHusband ? 'anh rể' : 'anh rể/chị dâu'}${suffix}`;
        if (rel.seniority === 'junior') return `${isWife ? 'em dâu' : isHusband ? 'em rể' : 'em rể/em dâu'}${suffix}`;
        return `${isWife ? 'chị/em dâu' : isHusband ? 'anh/em rể' : 'anh chị em dâu/rể'}${suffix}`;
    }
    if (rel.category === 'collateral' && rel.termCore) {
        const core = rel.termCore.replace(/ họ$/u, '');
        const spouseTerm = parentSiblingSpouseTerm(core, relative, region);
        const suffix = rel.termCore.endsWith(' họ') ? ' họ' : '';
        if (rel.prefix) {
            const prefix = rel.prefix === 'cụ' ? 'cụ' : pick(target, 'ông', 'bà', 'ông/bà');
            return `${prefix} ${spouseTerm.replace(/ (gái|trai)$/u, '')}${suffix}`;
        }
        return `${spouseTerm}${suffix}`;
    }
    if (rel.category === 'ancestor') {
        if (rel.depthSource === 1) return null; // xử lý riêng (mẹ kế, cha dượng, mẹ cả, dì)
        // "khác", không phải "sau": người này có thể là vợ cả còn bà ruột là vợ thứ.
        return `${pick(target, 'ông', 'bà', 'ông/bà')} kế (${pick(target, 'chồng', 'vợ', 'vợ/chồng')} khác của ${rel.label})`;
    }
    return `${pick(target, 'chồng', 'vợ', 'vợ/chồng')} của ${rel.label}`;
};

// Vợ/chồng khác của cha/mẹ: mẹ kế, cha dượng, mẹ cả (vợ cả), dì (vợ lẽ).
const stepParentTerm = (graph, sourceId, target, parentId, now) => {
    const parent = graph.person(parentId);
    if (genderOf(parent) === FEMALE || genderOf(target) === MALE) {
        return { label: 'cha dượng', genealogyLabel: `chồng khác của mẹ (${labelOf(parent)})` };
    }
    const bloodLink = graph.biologicalParentLink(sourceId) || graph.primaryParentLink(sourceId);
    const ownFamily = bloodLink ? graph.family(bloodLink.familyId) : null;
    const targetFamily = graph.unionsOf(parentId).find((family) => graph.spouseIdInFamily(family, parentId) === target.id);
    if (ownFamily && targetFamily && ownFamily.id !== targetFamily.id) {
        const ownRank = ownFamily.wife_rank;
        const targetRank = targetFamily.wife_rank;
        if (ownRank && targetRank && targetRank < ownRank) {
            return { label: 'mẹ cả', genealogyLabel: `${targetRank === 1 ? 'vợ cả' : `vợ thứ ${targetRank}`} của cha (${labelOf(parent)})` };
        }
        const ownInterval = unionInterval(graph, ownFamily, now);
        const targetInterval = unionInterval(graph, targetFamily, now);
        const concurrent = targetFamily.union_type === 'concubine'
            || (ownInterval.endKnown && targetInterval.endKnown
                && ((ownInterval.end === Infinity && targetInterval.end === Infinity)
                    || (Number.isFinite(Math.max(ownInterval.start, targetInterval.start))
                        && Math.max(ownInterval.start, targetInterval.start) < Math.min(ownInterval.end, targetInterval.end))));
        if (concurrent) return { label: 'dì', genealogyLabel: `vợ lẽ/vợ thứ của cha (${labelOf(parent)})` };
    }
    return { label: 'mẹ kế', genealogyLabel: `vợ sau của cha (${labelOf(parent)})` };
};

// Hai người chỉ nối với nhau bằng liên kết "con riêng" (step): cha dượng/mẹ kế theo vai cha hay mẹ của gia đình đó.
// Đã biết cha/mẹ của người con là vợ/chồng của người kia thì để stepParentTerm (mẹ cả, dì) và describeSpouseRelative
// ("con riêng của vợ") gọi tên, vì đủ dữ liệu hơn.
const describeStepLink = (graph, sourceId, targetId) => {
    const linkedFamily = (childId, parentId) => {
        const link = graph.parentLinks(childId, { types: ['step'] }).find((item) => graph.parentIdsOfFamily(item.familyId).includes(parentId));
        if (!link || graph.parentIds(childId, 'raised').some((id) => graph.spouseIds(parentId).includes(id))) return null;
        return graph.family(link.familyId);
    };
    const parentFamily = linkedFamily(sourceId, targetId);
    if (parentFamily) {
        const label = parentFamily.father_id === targetId ? 'cha dượng' : 'mẹ kế';
        return { kind: 'step', category: 'step_parent', relativeGeneration: -1, label, genealogyLabel: label, confidence: 0.85 };
    }
    if (!linkedFamily(targetId, sourceId)) return null;
    return { kind: 'step', category: 'step_child', relativeGeneration: 1, label: 'con riêng', genealogyLabel: 'con riêng của vợ/chồng', confidence: 0.85 };
};

const closestRelative = (graph, sourceId, candidateIds, region) => {
    let best = null;
    for (const candidateId of candidateIds) {
        if (candidateId === sourceId) continue;
        const rel = describeConsanguine(graph, sourceId, candidateId, region);
        if (!rel) continue;
        const distance = rel.depthSource + rel.depthTarget + (rel.kind === 'adoptive' ? 0.5 : 0);
        if (!best || distance < best.distance) best = { relativeId: candidateId, rel, distance };
    }
    return best;
};

const spouseWord = (spouse) => pick(spouse, 'chồng', 'vợ', 'vợ/chồng');

// Người được gọi là họ hàng của vợ/chồng nguồn.
const describeSpouseRelative = (graph, sourceId, targetId, region) => {
    const target = graph.person(targetId);
    for (const spouseId of graph.spouseIds(sourceId)) {
        const spouse = graph.person(spouseId);
        const rel = describeConsanguine(graph, spouseId, targetId, region);
        if (!rel) continue;
        const side = genderOf(spouse) === MALE ? 'chồng' : genderOf(spouse) === FEMALE ? 'vợ' : 'vợ/chồng';
        if (rel.category === 'descendant' && rel.depthTarget === 1) {
            return {
                kind: 'step',
                category: 'step_child',
                relativeGeneration: 1,
                label: `con riêng của ${side}`,
                genealogyLabel: `con riêng của ${side} ${labelOf(spouse)}`,
                confidence: 0.9,
            };
        }
        let label;
        if (rel.category === 'ancestor' && rel.depthSource === 1) {
            label = `${pick(target, region === 'north' ? 'bố' : region === 'south' ? 'ba' : 'cha', 'mẹ')} ${side}`;
        } else if (rel.category === 'sibling') {
            const head = rel.seniority === 'senior' ? pick(target, 'anh', 'chị', 'anh/chị') : rel.seniority === 'junior' ? 'em' : pick(target, 'anh/em', 'chị/em', 'anh/chị/em');
            label = `${head} ${side}`;
        } else {
            label = `${rel.label.replace(/ (trai|gái)$/u, '')} ${side}`;
        }
        return {
            kind: 'affinal',
            category: 'relative_of_spouse',
            relativeGeneration: rel.relativeGeneration,
            label,
            genealogyLabel: `${rel.label} của ${side} ${labelOf(spouse)}`,
            viaPersonId: spouseId,
            confidence: 0.88,
        };
    }
    return null;
};

// Vợ/chồng của hai người là anh chị em.
const describeCoInLaw = (graph, sourceId, targetId) => {
    const source = graph.person(sourceId);
    const target = graph.person(targetId);
    for (const spouseId of graph.spouseIds(sourceId)) {
        for (const targetSpouseId of graph.spouseIds(targetId)) {
            const kind = graph.siblingKind(spouseId, targetSpouseId);
            if (!kind || kind === 'step') continue;
            const seniority = seniorityWord(graph.compareSiblingSeniority(targetSpouseId, spouseId));
            const head = seniority === 'senior' ? 'anh' : seniority === 'junior' ? 'em' : 'anh/em';
            let label;
            if (genderOf(source) === MALE && genderOf(target) === MALE) label = `${head} cột chèo`;
            else if (genderOf(source) === FEMALE && genderOf(target) === FEMALE) label = seniority === 'senior' ? 'chị dâu' : seniority === 'junior' ? 'em dâu' : 'chị/em dâu';
            else label = genderOf(target) === MALE ? `${head} rể` : `${seniority === 'senior' ? 'chị' : seniority === 'junior' ? 'em' : 'chị/em'} dâu`;
            return { kind: 'affinal', category: 'co_in_law', relativeGeneration: 0, label, genealogyLabel: `${label} (vợ/chồng của anh chị em ${spouseWord(graph.person(spouseId))} bạn)`, confidence: 0.85 };
        }
    }
    return null;
};

module.exports = {
    affinalFromRelative,
    stepParentTerm,
    describeStepLink,
    closestRelative,
    spouseWord,
    describeSpouseRelative,
    describeCoInLaw,
};
