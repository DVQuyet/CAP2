// Giải thích vì sao người hỏi gọi X như vậy (intents/kinshipWhy.js). Quan hệ lấy từ cây theo quyền người hỏi;
// cách gọi trong câu hỏi mà khác với cây thì nói rõ, không giải thích cho cách gọi sai.
const relationshipEngine = require('./relationshipEngine');
const explanationService = require('./relationshipExplanationService');
const { kinshipReason } = require('./kinshipReason');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');
const { matchKinshipLabel, hasVietnameseDiacritics } = require('./kinshipTermService');
const { describeKinship } = require('../genealogy/core');

// Cách gọi trong câu hỏi có đúng với cây không. "bố" = "cha", "chú" khớp "chú họ" (kinshipTermService.js).
function isRightTerm(graph, viewerId, person, termKeys) {
    const structural = describeKinship(graph.kinship, Number(viewerId), Number(person.id), { region: graph.region });
    return termKeys.some((key) => matchKinshipLabel(structural, key, person.gender));
}

async function handleKinshipWhy(ctx) {
    const { clanId, currentMemberId, parsed } = ctx;
    const base = { success: true, intent: parsed.intent };
    if (!currentMemberId) return { ...base, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true, people: [] };
    const asked = await loadAskedPerson(ctx, parsed.entities.person);
    if (!asked.person) return asked.payload;
    const { person, graph } = asked;
    const name = relationshipEngine.personName(person);
    const relation = await relationshipEngine.findRelationship(currentMemberId, person.id, { clanId });
    if (!relation.found) {
        return { ...base, answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy đường quan hệ giữa bạn và ${name} nên không giải thích được cách gọi này.`, confidence: 0.35, people: peopleRefs([person]) };
    }
    const label = relation.relationshipLabel;
    const reason = kinshipReason({ graph, pathNodes: relation.pathNodes, viewerId: currentMemberId });
    const { term, termKeys } = parsed.entities;
    const differs = relation.relationshipPath.length > 0 && !isRightTerm(graph, currentMemberId, person, termKeys);
    const called = termKeys.length === 1 && !hasVietnameseDiacritics(term) ? termKeys[0] : term;
    return {
        ...base,
        answer: differs ? `Theo gia phả, ${name} là ${label} của bạn chứ không phải "${called}" (cách gọi có thể khác theo vùng miền).${reason ? ` ${reason}` : ''}` : reason || explanationService.explainRelationship(relation),
        confidence: parsed.confidence || 0.86,
        relationshipPath: relation.relationshipPath,
        pathNodes: relation.pathNodes,
        relationshipLabel: label,
        evidence: relation.evidence,
        pathVisualizer: explanationService.buildPathVisualizer(relation),
        targetPerson: { id: person.id, name },
        people: peopleRefs([person]),
    };
}

module.exports = { handleKinshipWhy };
