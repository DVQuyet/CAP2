// Phân loại ý định câu hỏi bằng luật. Các parser nằm ở intents/; file này chỉ giữ thứ tự gọi.
const { stripQuestionNoise } = require('./intents/shared');
const { parseSelfIdentity, parseClanInfo, parseClanHistory, parseGeneralChat } = require('./intents/identity');
const { parsePersonAnniversary, parseEventsUpcoming, parseEventLookup, parseMemoriesStories } = require('./intents/events');
const { parseChildStatus, parseChildren, parseSpouse, parseParents } = require('./intents/family');
const {
    parseCompareRelationship,
    parseCallTermQuestion,
    parseKinshipCallTerm,
    parseRelationshipToCurrentUser,
    parseKinshipLookup,
    parseNearestRelatives,
} = require('./intents/kinship');
const {
    parseDescendantCount,
    parseAgeRanking,
    parseGenerationRanking,
    parseStatsCount,
    parseSameGeneration,
    parseAncestors,
    parseGeneration,
} = require('./intents/stats');
const { parsePersonExists, parsePersonInfo } = require('./intents/person');

function parse(message) {
    const normalizedMessage = stripQuestionNoise(message);
    if (!normalizedMessage) {
        return { intent: 'unknown', confidence: 0, entities: {} };
    }

    const parsers = [
        parseSelfIdentity,
        parseClanInfo,
        parsePersonAnniversary,
        parseChildStatus,
        parseClanHistory,
        parsePersonExists,
        parseCompareRelationship,
        parseCallTermQuestion,
        parseKinshipCallTerm,
        parseRelationshipToCurrentUser,
        parseChildren,
        parseSpouse,
        parseNearestRelatives,
        parseDescendantCount,
        parseParents,
        parseKinshipLookup,
        parseAgeRanking,
        parseGenerationRanking,
        parseStatsCount,
        parseEventsUpcoming,
        parseMemoriesStories,
        parseSameGeneration,
        parseAncestors,
        parsePersonInfo,
        parseEventLookup,
        parseGeneralChat,
        parseGeneration,
    ];

    for (const parser of parsers) {
        const result = parser(normalizedMessage);
        if (result) return result;
    }

    return {
        intent: 'unknown',
        confidence: 0.25,
        entities: {},
    };
}

module.exports = {
    parse,
};
