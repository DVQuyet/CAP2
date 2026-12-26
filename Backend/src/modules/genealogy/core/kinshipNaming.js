// Xưng hô giữa hai người dựa trên cấu trúc gia phả (tổ tiên chung gần nhất, vai vế của nhánh,
// bên nội/ngoại, hôn nhân), không dựa vào chuỗi cạnh của đường đi.
// "Vai" theo phong tục Việt: con của nhánh trên (bác) là anh/chị dù ít tuổi hơn.
// Từ xưng hô: kinshipTerms.js; huyết thống: kinshipConsanguine.js; hôn nhân: kinshipAffinal.js.
const { toId } = require('./kinshipGraph');
const { labelOf } = require('./relationRules');
const {
    REGIONS,
    normalizeRegion,
    pick,
    parentSiblingTerm,
    parentSiblingSpouseTerm,
    seniorityWord,
} = require('./kinshipTerms');
const { describeConsanguine } = require('./kinshipConsanguine');
const {
    affinalFromRelative,
    stepParentTerm,
    describeStepLink,
    closestRelative,
    spouseWord,
    describeSpouseRelative,
    describeCoInLaw,
} = require('./kinshipAffinal');

const describeKinship = (graph, sourceIdInput, targetIdInput, options = {}) => {
    const region = normalizeRegion(options.region);
    const now = options.now || new Date();
    const sourceId = toId(sourceIdInput);
    const targetId = toId(targetIdInput);
    const source = graph.person(sourceId);
    const target = graph.person(targetId);
    if (!source || !target) return null;

    const consanguine = describeConsanguine(graph, sourceId, targetId, region);
    if (consanguine) return { ...consanguine, confidence: consanguine.seniority || !['sibling', 'cousin', 'collateral'].includes(consanguine.category) ? 0.95 : 0.85 };

    // Vợ/chồng.
    if (graph.spouseIds(sourceId).includes(targetId)) {
        const family = graph.unionsOf(sourceId).find((item) => graph.spouseIdInFamily(item, sourceId) === targetId);
        const ended = family && family.relationship_status !== 'active';
        const label = `${pick(target, 'chồng', 'vợ', 'vợ/chồng')}${ended ? ' (đã kết thúc)' : ''}`;
        return { kind: 'affinal', category: 'spouse', label, genealogyLabel: label, relativeGeneration: 0, confidence: 0.98 };
    }

    const stepLink = describeStepLink(graph, sourceId, targetId);
    if (stepLink) return stepLink;

    // Người đích thân là vợ/chồng của họ hàng của mình.
    const viaTargetSpouse = closestRelative(graph, sourceId, graph.spouseIds(targetId), region);
    if (viaTargetSpouse) {
        const { rel, relativeId } = viaTargetSpouse;
        const relative = graph.person(relativeId);
        if (rel.category === 'ancestor' && rel.depthSource === 1) {
            const step = stepParentTerm(graph, sourceId, target, relativeId, now);
            return { kind: 'step', category: 'step_parent', relativeGeneration: -1, confidence: 0.9, ...step };
        }
        const label = affinalFromRelative(graph, sourceId, target, relative, rel, region);
        if (label) {
            return {
                kind: 'affinal',
                category: 'spouse_of_relative',
                relativeGeneration: rel.relativeGeneration,
                label,
                genealogyLabel: `${spouseWord(target)} của ${rel.label} ${labelOf(relative)}`,
                viaPersonId: relativeId,
                confidence: rel.seniority || rel.category !== 'sibling' ? 0.9 : 0.8,
            };
        }
    }

    // Họ hàng của vợ/chồng mình.
    const spouseRelative = describeSpouseRelative(graph, sourceId, targetId, region);
    if (spouseRelative) return spouseRelative;

    // Anh chị em kế (con riêng của cha dượng/mẹ kế).
    if (graph.siblingKind(sourceId, targetId) === 'step') {
        const seniority = seniorityWord(graph.compareSiblingSeniority(targetId, sourceId));
        const head = seniority === 'senior' ? pick(target, 'anh', 'chị', 'anh/chị') : seniority === 'junior' ? 'em' : 'anh/chị/em';
        return { kind: 'step', category: 'step_sibling', relativeGeneration: 0, label: `${head} kế`, genealogyLabel: `${head} kế (con riêng của cha dượng/mẹ kế)`, confidence: 0.85 };
    }

    // Anh em cột chèo / chị em dâu: vợ/chồng của hai người là anh chị em.
    const coInLaw = describeCoInLaw(graph, sourceId, targetId);
    if (coInLaw) return coInLaw;

    // Thông gia: con của hai người lấy nhau.
    const childrenOfSource = graph.childIds(sourceId, 'kin');
    const childrenOfTarget = new Set(graph.childIds(targetId, 'kin'));
    if (childrenOfSource.some((childId) => graph.spouseIds(childId).some((spouseId) => childrenOfTarget.has(spouseId)))) {
        const label = region === 'south' ? 'sui gia' : 'thông gia';
        return { kind: 'affinal', category: 'co_parent_in_law', relativeGeneration: 0, label, genealogyLabel: `${label} (con hai bên lấy nhau)`, confidence: 0.9 };
    }

    return null;
};

module.exports = {
    REGIONS,
    normalizeRegion,
    describeKinship,
    describeConsanguine,
    parentSiblingTerm,
    parentSiblingSpouseTerm,
};
