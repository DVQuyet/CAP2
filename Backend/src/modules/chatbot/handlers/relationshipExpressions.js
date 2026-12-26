const { describePersonBrief, birthYearOf } = require('../chatbotFormat');
const { normalizeName, formatPeopleList } = require('../chatbotReplies');
const { toPositiveId } = require('../chatbotUtils');
const { plainTermToKey, hasVietnameseDiacritics } = require('../kinshipTermService');
const memberSearch = require('../memberSearchService');
const { nearMatchAnswer } = require('../nearName');
const confidenceService = require('../relationshipConfidenceService');
const relationshipEngine = require('../relationshipEngine');
const relationshipExplanationAI = require('../relationshipExplanationAI');
const explanationService = require('../relationshipExplanationService');
const { resolveRelationshipExpression } = require('../relationshipExpressionResolver');
const { parseNamedRelationshipExpression, pickRelationshipReading, parseRelationshipExpression } = require('../relationshipParsing');
const relationshipSuggestionService = require('../relationshipSuggestionService');

// Từ không dấu (thứ tự trong câu) -> key có dấu theo thứ tự đi từ người gốc ra; null nếu có từ không đổi được.
function chainKeysFromTerms(terms) {
    if (!Array.isArray(terms) || !terms.length) return null;
    const keys = terms.slice().reverse().map(plainTermToKey);
    return keys.every(Boolean) ? keys : null;
}

// Trả lời biểu thức quan hệ tính từ chính người hỏi ("em trai của bố tôi").
async function answerViewerKinshipChain({ clanId, currentMemberId, keys, intent, planner }) {
    const chain = await relationshipEngine.resolveKinshipChain(currentMemberId, keys, { clanId });
    if (!chain.ok) return null;
    const phrase = keys.slice().reverse().join(' của ');
    const people = chain.last;
    if (people.length === 1) {
        const relation = await relationshipEngine.findRelationship(currentMemberId, people[0].id, { clanId });
        const label = relation.found ? relation.relationshipLabel : null;
        const explanation = relation.found ? explanationService.explainRelationship(relation) : null;
        return {
            success: true,
            intent,
            answer: `Theo dữ liệu gia phả hiện tại, ${phrase} bạn là ${people[0].name}.${explanation ? ` ${explanation}` : (label ? ` Đó là ${label} của bạn.` : '')}`,
            confidence: 0.88,
            planner,
            relationshipPath: relation.found ? relation.relationshipPath : [],
            pathNodes: relation.found ? relation.pathNodes : [],
            relationshipLabel: label,
            evidence: relation.found ? relation.evidence : null,
            pathVisualizer: relation.found ? explanationService.buildPathVisualizer(relation) : null,
            targetPerson: { id: people[0].id, name: people[0].name },
            people: [{ id: people[0].id, name: people[0].name }],
        };
    }
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const described = await Promise.all(people.map(async (item) => {
        const relation = await relationshipEngine.findRelationship(currentMemberId, item.id, { clanId });
        if (Number(item.id) === Number(currentMemberId)) return `${item.name} (chính bạn)`;
        return relation.found ? `${item.name} (${relation.relationshipLabel} của bạn)` : item.name;
    }));
    return {
        success: true,
        intent,
        answer: `Theo dữ liệu gia phả hiện tại, ${phrase} bạn gồm: ${described.join(', ')}.`,
        confidence: 0.86,
        planner,
        people: people.map((item) => ({ id: item.id, name: item.name, generation: graph.people.get(Number(item.id))?.generation || null })),
    };
}

// "<quan hệ> của <tên người>": tìm người theo tên rồi đi theo chuỗi quan hệ từ người đó.
// Trả null để luồng cũ xử lý khi câu không có dạng này hoặc không tìm thấy tên.
async function handleNamedRelationshipExpression({ clanId, message, forced = null }) {
    const named = parseNamedRelationshipExpression(message);
    if (!named) return null;
    let search;
    if (forced?.personId && (!forced.subject || normalizeName(forced.subject) === normalizeName(named.personName))) {
        const chosen = await relationshipEngine.getPerson(forced.personId, { clanId });
        search = chosen ? { status: 'resolved', person: chosen, candidates: [chosen] } : await memberSearch.resolvePerson({ clanId, names: [named.personName] });
    } else {
        search = await memberSearch.resolvePerson({ clanId, names: [named.personName] });
    }
    if (search.status === 'not_found') return null;
    // Câu không dấu: nhiều cách đọc ("ba cua …" = cha / bà) thì tra gia phả rồi mới chọn; nhãn hiện có dấu ("cha của …").
    const ast = search.person ? await pickRelationshipReading(named, { clanId, currentMemberId: search.person.id, owner: relationshipEngine.personName(search.person) }) : named;
    if (ast.clarification) return ast.clarification;
    const accentedKeys = chainKeysFromTerms(ast.terms);
    const label = (accentedKeys && !hasVietnameseDiacritics(ast.originalTerms)
        ? accentedKeys.slice().reverse().join(' của ')
        : String(ast.originalTerms || ast.terms.join(' của '))).toLocaleLowerCase('vi-VN');
    if (search.status === 'ambiguous') {
        const candidateGraph = await relationshipEngine.loadClanGraph(clanId);
        const described = search.candidates.map((person) => describePersonBrief(candidateGraph.people.get(Number(person.id)) || person, candidateGraph, relationshipEngine.personName));
        return {
            success: true,
            intent: 'relationship_expression',
            answer: nearMatchAnswer({ subject: ast.personName, candidates: search.candidates, labels: described, ask: `${label} của` })
                || `Có ${search.candidates.length} người tên "${ast.personName}" trong gia phả: ${described.map((item, index) => `${index + 1}. ${item}`).join('; ')}. Bạn muốn hỏi ${label} của người nào? (bấm chọn hoặc trả lời số thứ tự)`,
            subject: ast.personName,
            candidates: search.candidates.map((person, index) => ({
                id: person.id, name: relationshipEngine.personName(person), generation: person.generation || null,
                birthYear: birthYearOf(candidateGraph.people.get(Number(person.id))), description: described[index],
            })),
            confidence: 0.5,
            needsClarification: true,
            people: search.candidates.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
        };
    }
    const base = search.person;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const structural = accentedKeys ? await relationshipEngine.resolveKinshipChain(base.id, accentedKeys, { clanId }) : null;
    const resolved = structural?.ok
        ? { ok: true, candidatePersonIds: structural.ids }
        : resolveRelationshipExpression({ ...ast, base: 'me' }, { sourcePersonId: base.id, graph });
    const baseName = relationshipEngine.personName(graph.people.get(Number(base.id)) || base);
    const people = (resolved.candidatePersonIds || [])
        .map((id) => graph.people.get(Number(id)))
        .filter(Boolean);
    if (!resolved.ok || !people.length) {
        return {
            success: true,
            intent: 'relationship_expression',
            answer: `Theo dữ liệu gia phả hiện tại, chưa có thông tin ${label} của ${baseName}.`,
            confidence: 0.6,
            sourcePerson: { id: base.id, name: baseName },
            people: [],
        };
    }
    return {
        success: true,
        intent: 'relationship_expression',
        answer: `Theo dữ liệu gia phả hiện tại, ${label} của ${baseName} ${people.length > 1 ? 'gồm' : 'là'}: ${formatPeopleList(people)}.`,
        confidence: ast.confidence,
        sourcePerson: { id: base.id, name: baseName },
        people: people.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
        relationshipExpression: ast,
    };
}

async function handleRelationshipExpression({ clanId, currentMemberId, message }) {
    const ast = await pickRelationshipReading(parseRelationshipExpression(message), { clanId, currentMemberId });
    if (ast.clarification || ast.needsClarification) return ast.clarification || null;
    const structuralKeys = currentMemberId ? chainKeysFromTerms(ast.terms) : null;
    if (structuralKeys) {
        const structural = await answerViewerKinshipChain({ clanId, currentMemberId, keys: structuralKeys, intent: 'relationship_expression' });
        if (structural) return structural;
    }

    const graph = await relationshipEngine.loadClanGraph(clanId);
    const resolved = resolveRelationshipExpression(ast, { sourcePersonId: currentMemberId, graph, peopleById: graph.people });

    if (!resolved.ok) {
        return {
            success: true,
            intent: 'relationship_expression',
            answer: 'Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy người khớp với quan hệ bạn hỏi.',
            confidence: 0.45,
            needsClarification: true,
            relationshipExpression: ast,
            resolution: resolved,
        };
    }

    const people = resolved.candidatePersonIds
        .map((id) => graph.people.get(Number(id)))
        .filter(Boolean);

    if (resolved.needsClarification) {
        return {
            success: true,
            intent: 'relationship_expression',
            answer: `Tôi tìm thấy nhiều người khớp với quan hệ này: ${formatPeopleList(people)}. Vui lòng chọn một người cụ thể để tôi trả lời chính xác hơn.`,
            confidence: Math.min(ast.confidence, 0.72),
            needsClarification: true,
            relationshipExpression: ast,
            resolution: resolved,
            people: people.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
        };
    }

    const target = people[0];
    if (!target) return null;

    const relation = await relationshipEngine.findRelationship(currentMemberId, target.id, { clanId });
    const expressionLabel = ast.terms.join(' của ');

    return {
        success: true,
        intent: 'relationship_expression',
        answer: `Theo dữ liệu gia phả hiện tại, ${expressionLabel} của bạn là ${relationshipEngine.personName(target)}.`,
        confidence: relation.found ? Math.min(relation.confidence, ast.confidence) : ast.confidence,
        relationshipExpression: ast,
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

async function handlePlannedRelationshipExpression({ clanId, currentMemberId, message, parsed, memory, planner }) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const responseIntent = parsed.intent || 'relationship_query';
    const base = parsed?.ast?.base || 'me';
    const picked = base === 'me' ? await pickRelationshipReading(parsed, { clanId, currentMemberId }) : parsed;
    if (picked.clarification) return { ...picked.clarification, intent: responseIntent, planner };
    const structuralKeys = base === 'me' && currentMemberId ? chainKeysFromTerms(picked.terms) : null;
    if (structuralKeys) {
        const structural = await answerViewerKinshipChain({ clanId, currentMemberId, keys: structuralKeys, intent: responseIntent, planner });
        if (structural) return structural;
    }
    const focusId = toPositiveId(memory?.currentFocusMember?.id || memory?.lastMentionedPersonId);
    const sourcePersonId = base === 'current_focus' ? focusId : currentMemberId;

    if (!sourcePersonId) {
        return {
            success: false,
            code: 'RELATIONSHIP_BASE_NOT_FOUND',
            intent: responseIntent,
            answer: 'Tôi chưa biết bạn đang nhắc tới người nào. Vui lòng nêu tên người đó.',
            confidence: 0,
            planner,
        };
    }

    const ast = {
        type: 'relationship_expression',
        base: 'me',
        chain: parsed.ast.steps,
        terms: parsed.ast.steps,
        needsClarification: false,
        confidence: parsed.confidence ?? 0.65,
    };
    const resolved = resolveRelationshipExpression(ast, {
        sourcePersonId,
        graph,
        peopleById: graph.people,
    });

    if (!resolved.ok) {
        return {
            success: false,
            error: 'RELATIONSHIP_NOT_FOUND',
            intent: responseIntent,
            answer: 'Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy người khớp với quan hệ bạn hỏi.',
            confidence: 0,
            planner,
            relationshipExpression: ast,
            resolution: resolved,
        };
    }

    const people = resolved.candidatePersonIds
        .map((id) => graph.people.get(Number(id)))
        .filter(Boolean);

    if (resolved.needsClarification) {
        return {
            success: true,
            intent: responseIntent,
            answer: `Tôi tìm thấy nhiều người khớp với quan hệ này: ${formatPeopleList(people)}. Vui lòng chọn một người cụ thể.`,
            confidence: Math.min(parsed.confidence || 0.65, 0.7),
            needsClarification: true,
            planner,
            relationshipExpression: ast,
            resolution: resolved,
            people: people.map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
        };
    }

    return answerPlannedRelationship({ clanId, graph, sourcePersonId, people, resolved, ast, responseIntent, planner });
}

async function answerPlannedRelationship({ clanId, graph, sourcePersonId, people, resolved, ast, responseIntent, planner }) {
    const target = people[0];
    if (!target) return null;

    const relation = await relationshipEngine.findRelationship(sourcePersonId, target.id, { clanId });
    if (!relation.found) {
        return {
            success: false,
            error: 'RELATIONSHIP_NOT_FOUND',
            intent: responseIntent,
            answer: 'Theo dữ liệu gia phả hiện tại, tôi chưa xác minh được đường quan hệ này trong gia phả.',
            confidence: 0,
            planner,
            relationshipExpression: ast,
            resolution: resolved,
        };
    }

    const confidence = confidenceService.scoreRelationship({
        relation,
        path: relation.relationshipPath,
        evidence: relation.evidence,
        candidateCount: relation.candidateCount || resolved.candidatePersonIds.length,
    });
    const aiExplanation = await relationshipExplanationAI.buildExplanation({
        relation,
        path: relation.relationshipPath,
        evidence: relation.evidence,
    });
    // Gợi ý câu hỏi tiếp dựng bằng luật từ quan hệ vừa tìm được, không tốn thêm lần gọi LLM.
    const suggestions = relationshipSuggestionService.ruleBasedSuggestions({ relation });
    const explanation = aiExplanation.explanation || explanationService.explainRelationship(relation);
    const sourceName = relation.sourceName || relationshipEngine.personName(graph.people.get(Number(sourcePersonId))) || 'bạn';

    return {
        success: true,
        intent: responseIntent,
        answer: explanation || `Theo dữ liệu gia phả hiện tại, ${relation.targetName} là ${relation.relationshipLabel} của ${sourceName}.`,
        relation: relation.relationshipLabel,
        confidence,
        source: 'rule_engine',
        planner,
        relationshipExpression: ast,
        resolution: resolved,
        relationshipPath: relation.relationshipPath,
        pathNodes: relation.pathNodes,
        relationshipKey: relation.relationshipKey,
        relationshipLabel: relation.relationshipLabel,
        explanation,
        evidence: relation.evidence,
        pathVisualizer: explanationService.buildPathVisualizer(relation),
        sourcePerson: { id: relation.sourcePerson.id, name: relation.sourceName },
        targetPerson: { id: relation.targetPerson.id, name: relation.targetName },
        people: [{ id: target.id, name: relationshipEngine.personName(target) }],
        suggestions,
        ai: {
            plannerUsed: planner?.source === 'llm_planner' && planner.accepted,
            explanationUsed: Boolean(aiExplanation.aiUsed),
        },
    };
}

module.exports = {
    handleNamedRelationshipExpression,
    handlePlannedRelationshipExpression,
    handleRelationshipExpression,
};
