const { capitalizeFirst } = require('./chatbotFormat');
const { resolveNamedPerson } = require('./chatbotPeople');
const { buildUnknownAnswer } = require('./chatbotReplies');
const {
    handleClanInfoIntent,
    handlePersonInfoIntent,
    handlePersonExistsIntent,
    handleClanHistoryIntent,
    handleMemoriesIntent,
    handleStatsIntent,
    handleEventsIntent,
    handleGeneralChatIntent,
} = require('./dataIntentHandlers');
const { handlePersonAnniversary, handleEventLookup } = require('./handlers/eventHandlers');
const { handleListChildren, handleFindSpouse, handleFindParents, handleChildStatus, handleSelfIdentity } = require('./handlers/familyHandlers');
const { handleFindGeneration, handleSameGeneration, handleDescendantCount, handleListAncestors } = require('./handlers/generationHandlers');
const { handleFindByKinship, handleNearestRelatives } = require('./handlers/kinshipHandlers');
const { handlePlannedRelationshipExpression, handleRelationshipExpression } = require('./handlers/relationshipExpressions');
const { handleFindRelationship, handleCompareRelationship, handleCoreferenceFollowUp } = require('./handlers/relationshipHandlers');
const { hasExtraIntent, handleExtraIntent } = require('./intentRegistry');

// LLM planner có thể trả entities là mảng; tên người đã được normalizePlannedEntities đổi dạng ngay sau khi lập kế hoạch.
function withKeywordEntity(parsed) {
    if (!Array.isArray(parsed.entities)) return parsed;
    return { ...parsed, entities: { keyword: String(parsed.entities.find(Boolean) || '') } };
}

async function dispatchIntent(context, question, plan) {
    const { res, clanId, currentMemberId, accountId, memorySessionId, chatbotContext, turn, conversationMemory } = context;
    const { message, memory } = question;
    const { namedRelationshipPayload, eventDraftPayload, parsed, planner } = plan;
    let responsePayload = null;
    if (namedRelationshipPayload) {
        responsePayload = { ...namedRelationshipPayload, planner };
    } else if (eventDraftPayload) {
        responsePayload = { ...eventDraftPayload, planner };
    } else if (hasExtraIntent(parsed.intent)) { // ý định mới đăng ký ở intentRegistry.js
        responsePayload = await handleExtraIntent(parsed.intent, { res, resolveNamedPerson, clanId, currentMemberId, accountId, message, parsed, context: chatbotContext, planner, turn, memory: memory || conversationMemory });
    } else if (parsed.intent === 'find_relationship') {
        responsePayload = await handleFindRelationship({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'compare_relationship') {
        responsePayload = await handleCompareRelationship({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'list_children') {
        responsePayload = await handleListChildren({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'find_spouse') {
        responsePayload = await handleFindSpouse({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'find_parents') {
        responsePayload = await handleFindParents({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'find_by_kinship') {
        responsePayload = await handleFindByKinship({ clanId, currentMemberId, parsed, memorySessionId, accountId });
    } else if (parsed.intent === 'find_generation') {
        responsePayload = await handleFindGeneration({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'same_generation') {
        responsePayload = await handleSameGeneration({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'kinship_call_term') {
        responsePayload = {
            success: true,
            intent: parsed.intent,
            answer: `${capitalizeFirst(parsed.entities.phrase)} được gọi là ${parsed.entities.term}. Muốn biết người đó trong gia phả, bạn hỏi "${capitalizeFirst(parsed.entities.phrase)} là ai?".`,
            confidence: parsed.confidence || 0.84,
            people: [],
        };
    } else if (parsed.intent === 'nearest_relatives') {
        responsePayload = await handleNearestRelatives({ clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'descendant_count') {
        responsePayload = await handleDescendantCount({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'list_ancestors') {
        responsePayload = await handleListAncestors({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'child_status') {
        responsePayload = await handleChildStatus({ res, clanId, currentMemberId, parsed });
    } else if (parsed.intent === 'person_anniversary') {
        responsePayload = await handlePersonAnniversary({ res, clanId, currentMemberId, accountId, user: turn.user, parsed });
    } else if (parsed.intent === 'event_lookup') {
        responsePayload = await handleEventLookup({ clanId, accountId, user: turn.user, parsed: withKeywordEntity(parsed) });
    } else if (parsed.intent === 'clan_info') {
        responsePayload = await handleClanInfoIntent({ parsed, context: chatbotContext, planner });
    } else if (parsed.intent === 'self_identity') {
        responsePayload = await handleSelfIdentity({ clanId, currentMemberId, parsed });
    } else {
        return dispatchRemainingIntent(context, question, plan);
    }
    return responsePayload;
}

async function dispatchRemainingIntent(context, { message, memory }, { parsed, planner }) {
    const { clanId, currentMemberId, accountId, chatbotContext, turn, conversationMemory } = context;
    let responsePayload = null;
    if ((parsed.intent === 'relationship_expression' || parsed.intent === 'relationship_query') && parsed.ast?.steps?.length) {
        responsePayload = await handlePlannedRelationshipExpression({
            clanId,
            currentMemberId,
            message,
            parsed,
            memory: memory || conversationMemory,
            planner,
        });
    } else if (parsed.intent === 'person_info') {
        responsePayload = await handlePersonInfoIntent({ clanId, currentMemberId, message, parsed, context: chatbotContext, planner, turn });
    } else if (parsed.intent === 'person_exists') {
        responsePayload = await handlePersonExistsIntent({ clanId, parsed, planner, turn });
    } else if (parsed.intent === 'clan_history') {
        responsePayload = await handleClanHistoryIntent({ message, parsed, context: chatbotContext, planner });
    } else if (parsed.intent === 'memories_stories') {
        responsePayload = await handleMemoriesIntent({ message, parsed, context: chatbotContext, planner });
    } else if (parsed.intent === 'stats_count' || parsed.intent === 'family_analytics') {
        responsePayload = await handleStatsIntent({ clanId, message, parsed, context: chatbotContext, planner });
    } else if (parsed.intent === 'events_upcoming') {
        responsePayload = await handleEventsIntent({ clanId, accountId, user: turn.user, message, parsed, context: chatbotContext, planner });
    } else if (parsed.intent === 'general_chat') {
        responsePayload = await handleGeneralChatIntent({ message, parsed, context: chatbotContext, planner });
    } else {
        responsePayload = await handleCoreferenceFollowUp({ clanId, currentMemberId, message, memory: memory || conversationMemory }) ||
            await handleRelationshipExpression({ clanId, currentMemberId, message }) || {
            success: true,
            intent: 'unknown',
            answer: buildUnknownAnswer(message),
            confidence: parsed.confidence,
            planner,
        };
    }
    return responsePayload;
}

module.exports = { dispatchIntent };
