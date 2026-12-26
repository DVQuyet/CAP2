// "Tôi có họ hàng gì với X không?" (L15): trả lời CÓ/KHÔNG bằng đường đi ngắn nhất trên đồ thị gia phả
// (relationshipEngine.findRelationship), không gọi LLM. Có thì nói quan hệ hai chiều và cho biết đó là quan hệ
// huyết thống hay qua hôn nhân; không có thì nói rõ là gia phả không ghi nhận quan hệ nào.
// Đồ thị đã lọc theo quyền người xem: quan hệ nhạy cảm bị ẩn với thành viên thường thì cũng không được nhắc tới.
const relationshipEngine = require('./relationshipEngine');
const explanationService = require('./relationshipExplanationService');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

const BLOOD = new Set(['ancestor', 'descendant', 'sibling', 'cousin', 'collateral']);
const BY_MARRIAGE = new Set(['spouse', 'spouse_of_relative', 'relative_of_spouse', 'co_in_law', 'co_parent_in_law', 'in_law_relative']);
const STEP = new Set(['step_parent', 'step_child', 'step_sibling']);

// Đường có cạnh con nuôi/thừa tự thì không gọi là cùng huyết thống dù nhãn xưng hô không ghi "nuôi" ("chú họ").
const viaAdoption = (relation) => relation.kinshipKind === 'adoptive' || (relation.relationshipPath || []).some((edge) => /adopt/.test(String(edge)))
    || (relation.edges || []).some((edge) => ['adopted', 'heir', 'foster'].includes(String(edge.childType || '')));

function natureNote(relation) {
    const category = relation.kinshipCategory;
    if (BLOOD.has(category)) {
        return viaAdoption(relation) || / nuôi\b/u.test(relation.relationshipLabel || '')
            ? ' Quan hệ này đi qua con nuôi (không cùng huyết thống).'
            : ' Đây là quan hệ cùng huyết thống.';
    }
    if (BY_MARRIAGE.has(category)) return ' Đây là quan hệ qua hôn nhân (thông gia, dâu rể), không cùng huyết thống.';
    if (STEP.has(category)) return ' Đây là quan hệ qua cha/mẹ kế hoặc con riêng, không cùng huyết thống.';
    return '';
}

async function personFor(ctx, self, names) {
    const { res, resolveNamedPerson, clanId, currentMemberId, parsed } = ctx;
    if (self) return relationshipEngine.getPerson(currentMemberId, { clanId });
    return resolveNamedPerson(res, clanId, parsed.intent, names, currentMemberId);
}

function noRelation(intent, nameA, nameB) {
    return {
        success: true,
        intent,
        answer: `Không. Theo dữ liệu gia phả hiện tại, tôi không thấy quan hệ họ hàng nào giữa ${nameA} và ${nameB}: trên cây không có đường nối nào giữa hai người.`,
        confidence: 0.6,
        relationshipPath: [],
    };
}

async function handleKinshipCheck(ctx) {
    const { clanId, currentMemberId, parsed } = ctx;
    const intent = parsed.intent;
    const entities = parsed.entities || {};
    const involvesSelf = entities.personASelf || entities.personBSelf;
    if (involvesSelf && !currentMemberId) {
        return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    }
    const personA = await personFor(ctx, entities.personASelf, entities.personAName);
    if (!personA) return null; // đã hỏi lại chọn người hoặc báo không tìm thấy qua res
    const personB = await personFor(ctx, entities.personBSelf, entities.personBName);
    if (!personB) return null;
    // Người hỏi luôn là gốc khi có mặt, để câu trả lời nói "bạn".
    const [source, target] = entities.personBSelf ? [personB, personA] : [personA, personB];
    const sourceLabel = involvesSelf ? 'bạn' : relationshipEngine.personName(source);
    const targetName = relationshipEngine.personName(target);
    if (Number(source.id) === Number(target.id)) {
        return { success: true, intent, answer: `${targetName} chính là ${sourceLabel}.`, confidence: 0.6, relationshipPath: [] };
    }
    const relation = await relationshipEngine.findRelationship(source.id, target.id, { clanId });
    if (!relation.found) return noRelation(intent, sourceLabel, targetName);
    const backward = await relationshipEngine.findRelationship(target.id, source.id, { clanId });
    const explained = explanationService.explainRelationship(relation, { viewerIsSource: involvesSelf })
        || `${targetName} là ${relation.relationshipLabel} của ${sourceLabel}.`;
    const reverse = backward.found ? ` Ngược lại, ${sourceLabel} là ${backward.relationshipLabel} của ${targetName}.` : '';
    return {
        success: true,
        intent,
        answer: `Có. ${explained}${reverse}${natureNote(relation)}`,
        confidence: Math.min(relation.confidence, parsed.confidence || 0.86),
        relationshipPath: relation.relationshipPath,
        pathNodes: relation.pathNodes,
        relationshipKey: relation.relationshipKey,
        relationshipLabel: relation.relationshipLabel,
        evidence: relation.evidence,
        pathVisualizer: explanationService.buildPathVisualizer(relation),
        sourcePerson: { id: relation.sourcePerson.id, name: relation.sourceName },
        targetPerson: { id: relation.targetPerson.id, name: relation.targetName },
    };
}

module.exports = { handleKinshipCheck };
