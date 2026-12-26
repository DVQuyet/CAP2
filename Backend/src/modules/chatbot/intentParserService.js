// Phân loại ý định câu hỏi bằng luật. Các parser nằm ở intents/; file này chỉ giữ thứ tự gọi.
// Mọi parser đọc chữ có dấu (bước L8; bản cũ bỏ dấu đã xóa ở L14).
const { stripQuestionNoise } = require('./intents/shared');
const { rephrase } = require('./intents/rephrase');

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
    require('./intents/kinshipWhy'),
    require('./intents/familySide'),
    require('./intents/inLawChain'),
    require('./intents/namedDescendants'),
    require('./intents/anniversaryCountdown'),
    require('./intents/firstAnniversary'),
    require('./intents/generationMembers'),
    require('./intents/childOrder'),
    require('./intents/scopedStats'),
    require('./intents/ageCompare'),
    require('./intents/zodiac'),
    require('./intents/birthElement'),
    require('./intents/elementList'),
    require('./intents/household'),
    require('./intents/ageList'),
    require('./intents/marriageDate'),
    require('./intents/lunarDate'),
    require('./intents/hometown'),
    require('./intents/missingInfo'),
    require('./intents/profileGaps'),
    require('./intents/memberList'),
    require('./intents/personExtra'),
    require('./intents/siblingRank'),
    require('./intents/kinFacts'),
    require('./intents/branch'),
    require('./intents/kinGroup'),
    require('./intents/assumedKin'),
    { parseOffTopic: require('./intents/offTopic').parseOffTopic },
];

// Thứ tự gọi; không đổi trong L8.
const ORDER = [
    'parseOffTopic', // thời tiết, thể thao, mật khẩu, chuyện riêng tư: từ chối, không tra tên người
    'parsePlanEvent', // chỉ nhận câu mở đầu bằng "lên/lập kế hoạch", "chuẩn bị"
    'parseSelfIdentity',
    'parseCustomsKnowledge', // chỉ câu kiến thức chung khớp trọn chủ đề trong kho; đứng trước clan_info, stats
    'parseClanInfo',
    'parseLunarDate', // đổi ngày âm/dương: trước câu giỗ và sự kiện "hôm nay"
    'parseHometownList', // "ai cùng quê với tôi", "bao nhiêu người quê X": trước câu đếm và câu tra tên người
    'parseMissingInfo', // "ai chưa có ngày sinh/ảnh/ngày giỗ": trước câu giỗ, câu đếm và câu tra tên người
    'parseMissingParents', // "ai chưa ghi cha mẹ"
    'parsePersonGaps', // "hồ sơ của tôi còn thiếu gì": sau parseMissingInfo (câu hỏi cả gia phả)
    'parseMemberList', // quê quán, con nuôi, thọ nhất, chưa có vợ/chồng: trước câu tra tên người
    'parseElementList', // "những ai mệnh Kim", "ai cùng mệnh với tôi"
    'parseBirthElement', // "X mệnh gì", "sinh năm 1984 tuổi gì", từ chối bói toán: trước câu tra tên người và câu hỏi tuổi
    'parsePersonExtra', // sinh nhật còn bao lâu, mất bao lâu, nghề nghiệp, anh em khác mẹ
    'parseMarriageDate', // "X cưới năm nào": trước câu hỏi cha mẹ, vợ chồng
    'parseFirstAnniversary', // "giỗ đầu của X": đứng trước parsePersonAnniversary (bản đó đọc nhầm tên "đầu của X")
    'parsePersonAnniversary',
    'parseAnniversaryCountdown',
    'parseChildOrder', // "X là con thứ mấy", "X có phải con trưởng không"
    'parseChildStatus',
    'parseSiblingRank', // "em út của bố tôi", "anh em tôi ai lớn nhất": trước câu thống kê cả họ
    'parseClanHistory',
    'parseAgeList', // "ai trên 80 tuổi", "có ai tuổi Thìn không": trước câu tra tên người
    'parsePersonExists',
    'parseHousehold', // "nhà X có mấy người": trước câu hỏi con và câu đếm cả dòng họ
    'parseZodiac', // "X tuổi con gì": trước câu hỏi số tuổi của một người
    'parseAgeCompare', // so tuổi hai người, "là anh hay em của"
    'parseBranch', // "dòng họ có mấy chi", "tôi thuộc chi nào": trước câu đếm cả họ
    'parseKinFacts', // "cách nhau mấy đời", "ai vai trên", "bên nội hay bên ngoại"
    'parseAssumedKin', // "con tôi gọi chú Nam là gì" khi gia phả chưa ghi con
    'parseKinGroup', // "mấy cô mấy chú", thông gia, chị em dâu, cọc chèo, đích tôn, "ai gọi tôi bằng anh"
    'parseRelatedPersonInfo',
    'parseCalledByQuestion',
    'parseKinshipWhy', // "vì sao tôi gọi X là chú"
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
    'parseGenerationMembers', // "Đời thứ 4 có những ai": trước câu đếm/đời của một người
    'parseScopedStats', // xếp hạng tuổi/đếm nam nữ có đời hoặc bên: trước bản không phạm vi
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

const ACCENT_PARSERS = inOrder(ACCENT_GROUPS);

function parse(message) {
    const normalizedMessage = rephrase(stripQuestionNoise(message));
    if (!normalizedMessage) {
        return { intent: 'unknown', confidence: 0, entities: {} };
    }

    for (const parser of ACCENT_PARSERS) {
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
