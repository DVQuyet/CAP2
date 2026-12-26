// Người thân bên dâu/rể: không cùng huyết thống, không phải vợ/chồng của họ hàng, nhưng nối với mình qua một cuộc hôn
// nhân trong họ. Không có từ xưng hô riêng nên gọi bằng mô tả, ví dụ "em trai của chị dâu", "mẹ của em rể",
// "em dâu họ của chồng". Trước đây describeKinship trả null và đường dự phòng theo chuỗi cạnh gọi nhầm là "anh họ".
// Chỉ chạy khi describeKinship của kinshipNaming không gọi tên được.
const { labelOf } = require('./relationRules');
const naming = require('./kinshipNaming');
const { toId } = require('./kinshipGraph');
const { pick } = require('./kinshipTerms');

// Dâu/rể và người cùng làm dâu/rể với mình: người thân của họ được gọi "<quan hệ> của <nhãn này>".
const IN_LAW_CATEGORIES = new Set(['spouse_of_relative', 'co_in_law']);
// Cha dượng, mẹ kế, con riêng, anh em kế: "em gái của cha dượng", "con trai của con riêng".
const STEP_CATEGORIES = new Set(['step_parent', 'step_child', 'step_sibling']);

const spouseWord = (person) => pick(person, 'chồng', 'vợ', 'vợ/chồng');

// Cha mẹ, con, anh chị em (kể cả quan hệ nuôi) của một người.
const closeKinOf = (graph, personId) => {
    const parents = graph.parentIds(personId, 'kin');
    const siblings = parents.flatMap((parentId) => graph.childIds(parentId, 'kin'));
    return [...new Set([...parents, ...graph.childIds(personId, 'kin'), ...siblings])].filter((id) => id !== personId);
};

// Người thân cách tới ba bước cha mẹ - con: thêm ông bà, cô chú, cháu. Xa hơn nữa thì không gọi tên.
const widerKinOf = (graph, personId) => {
    const seen = new Set([personId]);
    let frontier = [personId];
    for (let step = 0; step < 3; step += 1) {
        const next = new Set(frontier.flatMap((id) => [...graph.parentIds(id, 'kin'), ...graph.childIds(id, 'kin')]).filter((id) => !seen.has(id)));
        next.forEach((id) => seen.add(id));
        frontier = [...next];
    }
    seen.delete(personId);
    return [...seen];
};

// a) Người đích là người thân (theo kinOf) của một người dâu/rể: "em trai của chị dâu", "cô của con rể".
const viaInLaw = (graph, sourceId, targetId, options, kinOf, categories = IN_LAW_CATEGORIES) => {
    let best = null;
    for (const relativeId of kinOf(graph, targetId)) {
        if (relativeId === sourceId) continue;
        const viaRelative = naming.describeKinship(graph, sourceId, relativeId, options);
        if (!categories.has(viaRelative?.category)) continue;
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
const describeShallow = (graph, fromId, toIdValue, options, kinOf) => {
    const base = naming.describeKinship(graph, fromId, toIdValue, options);
    if (base) return { ...base, genealogyLabel: base.genealogyLabel || base.label };
    return viaInLaw(graph, fromId, toIdValue, options, kinOf);
};

const describeWithin = (graph, sourceId, targetId, options, kinOf) => {
    const direct = viaInLaw(graph, sourceId, targetId, options, kinOf);
    if (direct) return { kind: 'affinal', category: 'in_law_relative', ...direct };
    // b) Qua vợ/chồng của mình: "em dâu họ của chồng", "em trai của anh rể của vợ".
    for (const spouseId of graph.spouseIds(sourceId)) {
        if (spouseId === targetId) continue;
        const inner = describeShallow(graph, spouseId, targetId, options, kinOf);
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
    const childWord = (person) => pick(person, 'con trai', 'con gái', 'con');
    const hops = [
        ...graph.spouseIds(targetId).map((id) => [id, spouseWord(graph.person(targetId))]),
        ...graph.parentIds(targetId, 'kin').map((id) => [id, childWord(graph.person(targetId))]),
    ];
    for (const [spouseId, word] of hops) {
        if (spouseId === sourceId) continue;
        const inner = viaInLaw(graph, sourceId, spouseId, options, kinOf);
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

// d) Qua liên kết kế, theo thứ tự: cha mẹ kế, anh em kế của cha mẹ mình ("cha dượng của cha", không phải ông nội);
// con riêng của họ hàng mình ("con riêng của em trai"); người thân của cha mẹ kế, con riêng ("em trai của cha dượng").
const viaStep = (graph, sourceId, targetId, options) => {
    const middle = [
        ...graph.parentIds(sourceId, 'kin').map((id) => [id, STEP_CATEGORIES]),
        ...graph.parentIds(targetId, 'any').map((id) => [id, new Set(['step_child'])]),
    ];
    for (const [personId, categories] of middle) {
        if (personId === sourceId || personId === targetId) continue;
        const inner = naming.describeKinship(graph, personId, targetId, options);
        const own = categories.has(inner?.category) && naming.describeConsanguine(graph, sourceId, personId, naming.normalizeRegion(options.region));
        if (!own) continue;
        return {
            kind: 'affinal',
            category: 'in_law_relative',
            relativeGeneration: own.relativeGeneration + inner.relativeGeneration,
            label: `${inner.label} của ${own.label}`,
            genealogyLabel: `${inner.label} của ${own.label} ${labelOf(graph.person(personId))}`,
            viaPersonId: personId,
            confidence: 0.8,
        };
    }
    const kin = viaInLaw(graph, sourceId, targetId, options, closeKinOf, STEP_CATEGORIES);
    return kin && { kind: 'affinal', category: 'in_law_relative', ...kin };
};

// Người thân gần trước; không có mới xét ông bà, cô chú, cháu của dâu/rể.
const describeInLawRelative = (graph, sourceId, targetId, options = {}) => (
    describeWithin(graph, sourceId, targetId, options, closeKinOf)
    || viaStep(graph, sourceId, targetId, options)
    || describeWithin(graph, sourceId, targetId, options, widerKinOf)
);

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
