const { resolveNamedPerson } = require('../chatbotPeople');
const { formatPeopleList } = require('../chatbotReplies');
const { resolveCoreference } = require('../coreferenceResolver');
const { needsCurrentPersonAnswer } = require('../dataIntentHandlers');
const { ASK_WHO_ANSWER } = require('../plannedEntities');
const relationshipEngine = require('../relationshipEngine');
const explanationService = require('../relationshipExplanationService');
const { resolveRelationshipExpression } = require('../relationshipExpressionResolver');

async function handleFindRelationship({ res, clanId, currentMemberId, parsed }) {
    if (!currentMemberId) {
        return {
            success: true,
            intent: parsed.intent,
            answer: needsCurrentPersonAnswer(),
            confidence: 0.2,
            needsPersonSelection: true,
        };
    }
    let target = null;
    if (parsed.entities.source === 'selected_person' && parsed.entities.targetPersonId) {
        target = await relationshipEngine.getPerson(parsed.entities.targetPersonId, { clanId });
    } else if (Array.isArray(parsed.entities.targetName) && parsed.entities.targetName.length) {
        target = await resolveNamedPerson(res, clanId, parsed.intent, parsed.entities.targetName, currentMemberId);
    }
    if (!target && parsed.entities.source === 'selected_person') {
        return {
            success: false,
            intent: parsed.intent,
            answer: 'Vui lòng chọn một thành viên cụ thể để tôi xác định cách xưng hô.',
            confidence: 0.2,
        };
    }
    if (!target) return res.headersSent ? null : { success: true, intent: parsed.intent, answer: ASK_WHO_ANSWER, confidence: 0.3, needsClarification: true };

    const relation = await relationshipEngine.findRelationship(currentMemberId, target.id, { clanId });
    if (!relation.found) {
        return {
            success: true,
            intent: parsed.intent,
            answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy đường quan hệ giữa bạn và ${relationshipEngine.personName(target)}.`,
            confidence: 0.35,
            relationshipPath: [],
        };
    }

    return {
        success: true,
        intent: parsed.intent,
        answer: explanationService.explainRelationship(relation) || `Theo dữ liệu gia phả hiện tại, ${relation.targetName} là ${relation.relationshipLabel} của bạn.`,
        confidence: Math.min(relation.confidence, parsed.confidence),
        relationshipPath: relation.relationshipPath,
        pathNodes: relation.pathNodes,
        relationshipKey: relation.relationshipKey,
        relationshipLabel: relation.relationshipLabel,
        explanation: explanationService.explainRelationship(relation),
        evidence: relation.evidence,
        pathVisualizer: explanationService.buildPathVisualizer(relation),
        sourcePerson: { id: relation.sourcePerson.id, name: relation.sourceName },
        targetPerson: { id: relation.targetPerson.id, name: relation.targetName },
    };
}

async function handleCompareRelationship({ res, clanId, currentMemberId, parsed }) {
    const entities = parsed.entities || {};
    if ((entities.personASelf || entities.personBSelf) && !currentMemberId) {
        return { success: true, intent: parsed.intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    }
    const personA = entities.personASelf
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, parsed.intent, entities.personAName, currentMemberId);
    if (!personA) return null;
    const personB = entities.personBSelf
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, parsed.intent, entities.personBName, currentMemberId);
    if (!personB) return null;
    // Một bên là chính người hỏi: trả lời theo góc nhìn "bạn", nêu cả hai chiều.
    if (entities.personASelf || entities.personBSelf) {
        const other = entities.personASelf ? personB : personA;
        const forward = await relationshipEngine.findRelationship(currentMemberId, other.id, { clanId });
        const backward = await relationshipEngine.findRelationship(other.id, currentMemberId, { clanId });
        if (!forward.found) {
            return { success: true, intent: parsed.intent, answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy đường quan hệ giữa bạn và ${relationshipEngine.personName(other)}.`, confidence: 0.35, relationshipPath: [] };
        }
        const otherName = relationshipEngine.personName(other);
        const reverse = backward.found ? ` Ngược lại, bạn là ${backward.relationshipLabel} của ${otherName}.` : '';
        return {
            success: true,
            intent: parsed.intent,
            answer: `${explanationService.explainRelationship(forward)}${reverse}`,
            confidence: Math.min(forward.confidence, parsed.confidence),
            relationshipPath: forward.relationshipPath,
            pathNodes: forward.pathNodes,
            relationshipLabel: forward.relationshipLabel,
            evidence: forward.evidence,
            pathVisualizer: explanationService.buildPathVisualizer(forward),
            sourcePerson: { id: forward.sourcePerson.id, name: forward.sourceName },
            targetPerson: { id: forward.targetPerson.id, name: forward.targetName },
        };
    }

    const relation = await relationshipEngine.findRelationship(personA.id, personB.id, { clanId });
    if (!relation.found) {
        return {
            success: true,
            intent: parsed.intent,
            answer: `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy đường quan hệ giữa ${relationshipEngine.personName(personA)} và ${relationshipEngine.personName(personB)}.`,
            confidence: 0.35,
            relationshipPath: [],
        };
    }

    return {
        success: true,
        intent: parsed.intent,
        answer: await (async () => {
            const base = explanationService.explainRelationship(relation, { viewerIsSource: false }) || `Theo dữ liệu gia phả hiện tại, ${relation.targetName} là ${relation.relationshipLabel} của ${relation.sourceName}.`;
            const backward = await relationshipEngine.findRelationship(personB.id, personA.id, { clanId });
            return backward.found ? `${base} Ngược lại, ${relation.sourceName} là ${backward.relationshipLabel} của ${relation.targetName}.` : base;
        })(),
        confidence: Math.min(relation.confidence, parsed.confidence),
        relationshipPath: relation.relationshipPath,
        pathNodes: relation.pathNodes,
        relationshipKey: relation.relationshipKey,
        relationshipLabel: relation.relationshipLabel,
        explanation: explanationService.explainRelationship(relation, { viewerIsSource: false }),
        evidence: relation.evidence,
        pathVisualizer: explanationService.buildPathVisualizer(relation),
        sourcePerson: { id: relation.sourcePerson.id, name: relation.sourceName },
        targetPerson: { id: relation.targetPerson.id, name: relation.targetName },
    };
}

async function handleCoreferenceFollowUp({ clanId, currentMemberId, message, memory }) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const coreference = resolveCoreference(message, memory, {
        peopleById: graph.people,
        clanId,
        sourcePersonId: currentMemberId,
    });

    if (!coreference.resolved) {
        if (!coreference.needsClarification) return null;
        return {
            success: true,
            intent: 'follow_up_relationship_query',
            answer: 'Tôi chưa biết bạn đang nhắc tới người nào. Bạn hãy nêu tên người đó một lần nữa nhé.',
            confidence: 0.35,
            needsClarification: true,
            coreference,
        };
    }

    if (!Array.isArray(coreference.chain) || !coreference.chain.length) return null;

    const resolved = resolveRelationshipExpression({
        type: 'relationship_expression',
        base: 'me',
        chain: coreference.chain,
        needsClarification: false,
    }, {
        sourcePersonId: coreference.basePersonId,
        graph,
        peopleById: graph.people,
    });

    if (!resolved.ok) {
        return {
            success: true,
            intent: 'follow_up_relationship_query',
            answer: 'Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy người khớp với câu hỏi tiếp theo của bạn.',
            confidence: 0.45,
            needsClarification: true,
            coreference,
            resolution: resolved,
        };
    }
    return answerCoreference({ clanId, graph, coreference, resolved });
}

async function answerCoreference({ clanId, graph, coreference, resolved }) {
    const people = resolved.candidatePersonIds
        .map((id) => graph.people.get(Number(id)))
        .filter(Boolean);

    if (resolved.needsClarification) {
        return {
            success: true,
            intent: 'follow_up_relationship_query',
            answer: `Tôi tìm thấy nhiều người khớp với câu hỏi này: ${formatPeopleList(people)}. Vui lòng chọn một người cụ thể.`,
            confidence: 0.65,
            needsClarification: true,
            coreference,
            resolution: resolved,
            people: people.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
        };
    }

    const target = people[0];
    if (!target) return null;

    const relation = await relationshipEngine.findRelationship(coreference.basePersonId, target.id, { clanId });
    const basePerson = graph.people.get(Number(coreference.basePersonId));
    const relationshipText = coreference.relationshipTerms.join(' của ');

    return {
        success: true,
        intent: 'follow_up_relationship_query',
        answer: `Theo dữ liệu gia phả hiện tại, ${relationshipText} ${coreference.referencedPersonName || relationshipEngine.personName(basePerson)} là ${relationshipEngine.personName(target)}.`,
        confidence: relation.found ? Math.min(relation.confidence, 0.78) : 0.72,
        coreference,
        resolution: resolved,
        people: [{ id: target.id, name: relationshipEngine.personName(target) }],
        ...(relation.found ? {
            relationshipPath: relation.relationshipPath,
            pathNodes: relation.pathNodes,
            relationshipKey: relation.relationshipKey,
            relationshipLabel: relation.relationshipLabel,
            explanation: explanationService.explainRelationship(relation),
            evidence: relation.evidence,
            pathVisualizer: explanationService.buildPathVisualizer(relation),
            sourcePerson: { id: relation.sourcePerson.id, name: relation.sourceName },
            targetPerson: { id: relation.targetPerson.id, name: relation.targetName },
        } : {}),
    };
}

module.exports = { handleFindRelationship, handleCompareRelationship, handleCoreferenceFollowUp };
