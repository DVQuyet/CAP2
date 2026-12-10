const { parseRelationshipExpression, questionMode } = require('./text/relationshipParser');
const { toNFC } = require('./text/vietnameseText');
const { pattern } = require('./text/pattern');
const { findPronoun } = require('./conversationPronouns');

// Câu có đại từ ("vợ của bác ấy", "người đó có con không") đọc trên chữ có dấu: thay đại từ bằng "tôi" rồi dùng
// parser quan hệ có dấu (text/relationshipParser); người gốc của chuỗi quan hệ là người được nhắc trước đó.
const HAS_RELATION = pattern('^ có (?<rest>.+?)(?: không)?\\s*[?.!]*$');

function personById(id, peopleById) {
    if (!id || !peopleById) return null;
    if (typeof peopleById.get === 'function') return peopleById.get(Number(id)) || peopleById.get(String(id)) || null;
    return peopleById[id] || peopleById[String(id)] || null;
}

// Câu không dấu có nhiều cách đọc ("ba" là cha hay bà) thì không đoán: trả null để luồng thường hỏi lại.
function chainOf(expressionText) {
    const parsed = parseRelationshipExpression(expressionText);
    if (parsed.needsClarification || parsed.readings || !parsed.chain?.length) return null;
    return { terms: parsed.terms, chain: parsed.chain };
}

function parseFollowUpExpression(text, pronoun) {
    const before = text.slice(0, pronoun.start);
    const after = text.slice(pronoun.end);
    const plain = questionMode(text) === 'plain'; // câu không dấu: chữ chèn vào cũng không dấu để giữ kiểu câu
    if (before.trim()) return chainOf(`${before}${plain ? 'toi' : 'tôi'}${after}`);
    const hasRelation = HAS_RELATION.match(after);
    return hasRelation ? chainOf(`${hasRelation.groups.rest} ${plain ? 'cua toi' : 'của tôi'}`) : null;
}

function resolveCoreference(text, memory, context = {}) {
    const normalizedText = toNFC(String(text || '')).trim();
    const pronoun = findPronoun(normalizedText);
    if (!pronoun) {
        return {
            resolved: false,
            needsClarification: false,
            reason: 'no_coreference_term',
        };
    }

    const focusId = memory?.currentFocusMember?.id || memory?.recentEntities?.[memory.recentEntities.length - 1]?.id;
    const referencedPersonId = Number(memory?.lastMentionedPersonId || focusId);
    if (!Number.isFinite(referencedPersonId) || referencedPersonId <= 0) {
        return {
            resolved: false,
            needsClarification: true,
            reason: 'missing_conversation_reference',
        };
    }

    const referencedPerson = personById(referencedPersonId, context.peopleById);
    if (!referencedPerson) {
        return {
            resolved: false,
            needsClarification: true,
            reason: 'reference_not_allowed',
        };
    }

    if (context.clanId && Number(referencedPerson.clan_id) && Number(referencedPerson.clan_id) !== Number(context.clanId)) {
        return {
            resolved: false,
            needsClarification: true,
            reason: 'reference_not_allowed',
        };
    }

    const expression = parseFollowUpExpression(normalizedText, pronoun);
    if (!expression?.chain?.length) {
        return {
            resolved: true,
            resolvedText: `${normalizedText.slice(0, pronoun.start)}${memory.lastMentionedPersonName || memory?.currentFocusMember?.name || String(referencedPersonId)}${normalizedText.slice(pronoun.end)}`,
            referencedPersonId,
            reason: 'last_mentioned_person',
        };
    }

    return {
        resolved: true,
        intent: 'follow_up_relationship_query',
        basePersonId: referencedPersonId,
        referencedPersonId,
        referencedPersonName: memory.lastMentionedPersonName || memory?.currentFocusMember?.name || null,
        relationshipTerms: expression.terms,
        chain: expression.chain,
        reason: 'last_mentioned_person',
    };
}

module.exports = {
    resolveCoreference,
};
