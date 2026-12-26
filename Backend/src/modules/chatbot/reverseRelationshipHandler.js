// "X gọi tôi là gì?" (L15): X xưng hô với người hỏi thế nào. Đồ thị gia phả trả lời, không gọi LLM:
// Đồ thị đã lọc theo quyền người xem (relationshipEngine.runWithViewer); câu trả lời chỉ có tên và xưng hô.
const relationshipEngine = require('./relationshipEngine');
const explanationService = require('./relationshipExplanationService');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

function notFound(intent, name) {
    return {
        success: true,
        intent,
        answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy đường quan hệ giữa bạn và ${name}, nên chưa biết ${name} gọi bạn là gì.`,
        confidence: 0.35,
        relationshipPath: [],
    };
}

async function handleReverseRelationship({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const intent = parsed.intent;
    if (!currentMemberId) {
        return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    }
    const names = parsed.entities?.personName || [];
    const other = await resolveNamedPerson(res, clanId, intent, names, currentMemberId);
    if (!other) return null; // đã hỏi lại chọn người hoặc báo không tìm thấy qua res
    const otherName = relationshipEngine.personName(other);
    if (Number(other.id) === Number(currentMemberId)) {
        return { success: true, intent, answer: `${otherName} chính là bạn.`, confidence: 0.6, relationshipPath: [] };
    }
    const backward = await relationshipEngine.findRelationship(other.id, currentMemberId, { clanId });
    if (!backward.found) return notFound(intent, otherName);
    const forward = await relationshipEngine.findRelationship(currentMemberId, other.id, { clanId });
    const askingRole = parsed.entities.askGrandchild && forward.found;
    const relation = askingRole ? forward : backward;
    const who = forward.found ? `${otherName} (${forward.relationshipLabel} của bạn)` : otherName;
    const path = !askingRole && explanationService.explainRelationship(backward, { viewerIsSource: false });
    return {
        success: true, intent,
        answer: askingRole
            ? `${otherName} là ${forward.relationshipLabel} của bạn. ${otherName} gọi bạn bằng ${backward.relationshipLabel}.`
            : `${who} gọi bạn là ${backward.relationshipLabel}.${path ? ` ${path}` : ''}`,
        confidence: Math.min(relation.confidence, parsed.confidence || 0.86),
        relationshipPath: relation.relationshipPath, pathNodes: relation.pathNodes,
        relationshipKey: relation.relationshipKey, relationshipLabel: relation.relationshipLabel,
        evidence: relation.evidence,
        pathVisualizer: explanationService.buildPathVisualizer(relation),
        sourcePerson: { id: relation.sourcePerson.id, name: relation.sourceName },
        targetPerson: { id: relation.targetPerson.id, name: relation.targetName },
    };
}

module.exports = { handleReverseRelationship };
