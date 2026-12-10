// Phân loại ý định câu hỏi bằng luật. Các parser nằm ở intents/; file này chỉ giữ thứ tự gọi.
// Cờ CHATBOT_ACCENT_FIRST bật: dùng parser đọc chữ có dấu ở intents/*.js (bước L8); tắt: bản cũ ở intents/legacy/.
// Nhóm nào chưa chuyển thì bản mới chính là bản cũ.
const { accentFirst } = require('./accentFirstFlag');
const { stripQuestionNoise } = require('./intents/shared');

const LEGACY_GROUPS = [
    require('./intents/legacy/identity'),
    require('./intents/legacy/events'),
    require('./intents/legacy/family'),
    require('./intents/legacy/kinship'),
    require('./intents/legacy/stats'),
    require('./intents/legacy/person'),
    require('./intents/relatedInfo'),
    require('./intents/customs'),
    require('./intents/planEvent'),
    require('./intents/calledBy'),
    require('./intents/kinshipCheck'),
    require('./intents/familySide'),
    require('./intents/inLawChain'),
    require('./intents/namedDescendants'),
    require('./intents/anniversaryCountdown'),
];
const ACCENT_GROUPS = [
    require('./intents/identity'),
    require('./intents/events'),
    require('./intents/family'),
    require('./intents/kinship'),
    require('./intents/stats'),
    require('./intents/person'),
    require('./intents/relatedInfo'),
    require('./intents/customs'),
    require('./intents/planEvent'),
    require('./intents/calledBy'),
    require('./intents/kinshipCheck'),
    require('./intents/familySide'),
    require('./intents/inLawChain'),
    require('./intents/namedDescendants'),
    require('./intents/anniversaryCountdown'),
];

// Thứ tự gọi; không đổi trong L8.
const ORDER = [
    'parsePlanEvent', // chỉ nhận câu mở đầu bằng "lên/lập kế hoạch", "chuẩn bị"
    'parseSelfIdentity',
    'parseCustomsKnowledge', // chỉ câu kiến thức chung khớp trọn chủ đề trong kho; đứng trước clan_info, stats
    'parseClanInfo',
    'parsePersonAnniversary',
    'parseAnniversaryCountdown',
    'parseChildStatus',
    'parseClanHistory',
    'parsePersonExists',
    'parseRelatedPersonInfo',
    'parseCalledByQuestion',
    'parseKinshipCheck',
    'parseFamilySide',
    'parseCompareRelationship',
    'parseCallTermQuestion',
    'parseKinshipCallTerm',
    'parseRelationshipToCurrentUser',
    'parseChildren',
    'parseSpouse',
    'parseNearestRelatives',
    'parseDescendantCount',
    'parseParents',
    'parseKinshipLookup',
    'parseInLawChain',
    'parseNamedDescendants',
    'parseAgeRanking',
    'parseGenerationRanking',
    'parseStatsCount',
    'parseEventsUpcoming',
    'parseMemoriesStories',
    'parseSameGeneration',
    'parseAncestors',
    'parsePersonInfo',
    'parseEventLookup',
    'parseGeneralChat',
    'parseGeneration',
];

function inOrder(groups) {
    const byName = Object.assign({}, ...groups);
    return ORDER.map((name) => {
        if (typeof byName[name] !== 'function') throw new Error(`intentParserService: thiếu parser ${name}`);
        return byName[name];
    });
}

const LEGACY_PARSERS = inOrder(LEGACY_GROUPS);
const ACCENT_PARSERS = inOrder(ACCENT_GROUPS);

function parse(message) {
    const normalizedMessage = stripQuestionNoise(message);
    if (!normalizedMessage) {
        return { intent: 'unknown', confidence: 0, entities: {} };
    }

    const parsers = accentFirst() ? ACCENT_PARSERS : LEGACY_PARSERS;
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
