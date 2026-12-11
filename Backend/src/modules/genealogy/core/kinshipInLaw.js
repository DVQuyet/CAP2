// Người thân bên dâu/rể: không cùng huyết thống, không phải vợ/chồng của họ hàng, nhưng nối với mình qua một cuộc hôn
// nhân trong họ. Không có từ xưng hô riêng nên gọi bằng mô tả, ví dụ "em trai của chị dâu", "mẹ của em rể",
// "em dâu họ của chồng". Trước đây describeKinship trả null và đường dự phòng theo chuỗi cạnh gọi nhầm là "anh họ".
// Chỉ chạy khi describeKinship của kinshipNaming không gọi tên được.
const { labelOf } = require('./relationRules');
const naming = require('./kinshipNaming');
const { toId, MALE, FEMALE } = require('./kinshipGraph');

// Dâu/rể và người cùng làm dâu/rể với mình: người thân của họ được gọi "<quan hệ> của <nhãn này>".
const IN_LAW_CATEGORIES = new Set(['spouse_of_relative', 'co_in_law']);

const spouseWord = (person) => (person?.gender === MALE ? 'chồng' : person?.gender === FEMALE ? 'vợ' : 'vợ/chồng');

// Cha mẹ, con, anh chị em (kể cả quan hệ nuôi) của một người.
const closeKinOf = (graph, personId) => {
    const parents = graph.parentIds(personId, 'kin');
    const siblings = parents.flatMap((parentId) => graph.childIds(parentId, 'kin'));
    return [...new Set([...parents, ...graph.childIds(personId, 'kin'), ...siblings])].filter((id) => id !== personId);
};

// a) Người đích là cha mẹ/anh chị em/con của một người dâu/rể: "em trai của chị dâu".
const viaInLaw = (graph, sourceId, targetId, options) => {
    let best = null;
    for (const relativeId of closeKinOf(graph, targetId)) {
        if (relativeId === sourceId) continue;
        const viaRelative = naming.describeKinship(graph, sourceId, relativeId, options);
        if (!IN_LAW_CATEGORIES.has(viaRelative?.category)) continue;
        const rel = naming.describeConsanguine(graph, relativeId, targetId, naming.normalizeRegion(options.region));
        if (!rel) continue;
        const distance = rel.depthSource + rel.depthTarget;
        if (best && best.distance <= distance) continue;
        best = { distance, relativeId, viaRelative, rel };
    }
    if (!best) return null;
    const { relativeId, viaRelative, rel } = best;
    return {
        relativeGeneration: Number(viaRelative.relativeGeneration || 0) + Number(rel.relativeGeneration || 0),
        label: `${rel.label} của ${viaRelative.label}`,
        genealogyLabel: `${rel.label} của ${viaRelative.label} ${labelOf(graph.person(relativeId))}`,
        viaPersonId: relativeId,
        confidence: 0.8,
    };
};

// Bước a, hoặc nhãn đầy đủ của kinshipNaming, nhìn từ một người khác (vợ/chồng của mình hoặc của người đích).
const describeShallow = (graph, fromId, toIdValue, options) => {
    const base = naming.describeKinship(graph, fromId, toIdValue, options);
    if (base) return { ...base, genealogyLabel: base.genealogyLabel || base.label };
    return viaInLaw(graph, fromId, toIdValue, options);
};

const describeInLawRelative = (graph, sourceId, targetId, options = {}) => {
    const direct = viaInLaw(graph, sourceId, targetId, options);
    if (direct) return { kind: 'affinal', category: 'in_law_relative', ...direct };
    // b) Qua vợ/chồng của mình: "em dâu họ của chồng", "em trai của anh rể của vợ".
    for (const spouseId of graph.spouseIds(sourceId)) {
        if (spouseId === targetId) continue;
        const inner = describeShallow(graph, spouseId, targetId, options);
        if (!inner) continue;
        const word = spouseWord(graph.person(spouseId));
        return {
            kind: 'affinal',
            category: 'in_law_relative',
            relativeGeneration: Number(inner.relativeGeneration || 0),
            label: `${inner.label} của ${word}`,
            genealogyLabel: `${inner.genealogyLabel} của ${word} ${labelOf(graph.person(spouseId))}`,
            viaPersonId: spouseId,
            confidence: 0.75,
        };
    }
    // c) Vợ/chồng hoặc con của người thân bên dâu/rể: "vợ của em trai của con rể", "con trai của em trai của anh rể".
    const childWord = (person) => (person?.gender === MALE ? 'con trai' : person?.gender === FEMALE ? 'con gái' : 'con');
    const hops = [
        ...graph.spouseIds(targetId).map((id) => [id, spouseWord(graph.person(targetId))]),
        ...graph.parentIds(targetId, 'kin').map((id) => [id, childWord(graph.person(targetId))]),
    ];
    for (const [spouseId, word] of hops) {
        if (spouseId === sourceId) continue;
        const inner = viaInLaw(graph, sourceId, spouseId, options);
        if (!inner) continue;
        return {
            kind: 'affinal',
            category: 'in_law_relative',
            relativeGeneration: inner.relativeGeneration + (word.startsWith('con') ? 1 : 0),
            label: `${word} của ${inner.label}`,
            genealogyLabel: `${word} của ${inner.genealogyLabel}`,
            viaPersonId: spouseId,
            confidence: 0.75,
        };
    }
    return null;
};

// describeKinship kèm bước cuối cho người thân bên dâu/rể. options như describeKinship của kinshipNaming;
// options.inLaw === false bỏ bước này (vòng quét cả cây theo từ xưng hô không cần, vì nhãn mô tả không khớp từ nào).
const describeKinship = (graph, sourceIdInput, targetIdInput, options = {}) => {
    const base = naming.describeKinship(graph, sourceIdInput, targetIdInput, options);
    if (base || options.inLaw === false) return base;
    const sourceId = toId(sourceIdInput);
    const targetId = toId(targetIdInput);
    if (!graph.person(sourceId) || !graph.person(targetId) || sourceId === targetId) return null;
    return describeInLawRelative(graph, sourceId, targetId, options);
};

module.exports = { describeKinship, describeInLawRelative };
