// Parser ý định đọc chữ có dấu (bước L8): người hỏi là ai, thông tin và lịch sử dòng họ, chào hỏi.
// Bản cũ (bỏ dấu) ở legacy/identity.js; intentParserService chọn bản theo cờ CHATBOT_ACCENT_FIRST.
// Mẫu viết một lần bằng chữ có dấu; câu không dấu và câu thiếu dấu vài chữ do accentMatch xử lý.
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');

const SELF_IDENTITY = words('^(?:tôi là ai(?: trong gia phả)?$|.*\\btôi đang là ai\\b|.*\\bthông tin của tôi\\b)');

function parseSelfIdentity(message) {
    if (!SELF_IDENTITY.test(stripQuestionNoise(message))) return null;
    return {
        intent: 'self_identity',
        confidence: 0.9,
        entities: {},
    };
}

const HALL = words('\\b(?:nhà thờ|từ đường)\\b');
const WHERE = words('\\b(?:ở đâu|địa chỉ|nằm ở|chỗ nào|tại đâu|nằm đâu)\\b');
const HEAD = words('\\b(?:trưởng họ|tộc trưởng|trưởng tộc|trưởng chi)\\b');
const IN_CLAN = words('\\b(?:dòng họ|họ tộc|họ mình|họ nhà|nhà mình|nhà tôi|gia phả|dòng tộc)\\b');
const NOTABLE = words('\\b(?:làm quan|quan to|chức vụ|chức sắc|thành đạt|nổi tiếng|làm to|giàu nhất)\\b');
const ELDEST_DAUGHTER_IN_LAW = words('\\b(?:dâu trưởng|dâu cả|con dâu trưởng)\\b');

// "Nhà thờ họ ở đâu?", "Ai là trưởng họ?"
function parseClanInfo(message) {
    const text = stripQuestionNoise(message);
    if (HALL.test(text) && WHERE.test(text)) {
        return { intent: 'clan_info', confidence: 0.88, entities: { field: 'hall' } };
    }
    if (HEAD.test(text)) {
        return { intent: 'clan_info', confidence: 0.86, entities: { field: 'head' } };
    }
    // Chức vụ, thành tích, "dâu trưởng": gia phả chưa có trường dữ liệu này, trả lời rõ thay vì "chưa hiểu".
    const inClan = IN_CLAN.test(text);
    if (inClan && NOTABLE.test(text)) {
        return { intent: 'clan_info', confidence: 0.7, entities: { field: 'notable' } };
    }
    if (inClan && ELDEST_DAUGHTER_IN_LAW.test(text)) {
        return { intent: 'clan_info', confidence: 0.7, entities: { field: 'eldest_daughter_in_law' } };
    }
    return null;
}

const ASKS_HISTORY = words('\\b(?:lịch sử|nguồn gốc|truyền thống|từ đâu|xuất xứ|giới thiệu|thông tin|nói về gì|là gì)\\b');
const CLAN_SCOPE = words('\\b(?:dòng họ|họ tộc|gia phả|dòng tộc)\\b');

function parseClanHistory(message) {
    const text = stripQuestionNoise(message);
    if (!ASKS_HISTORY.test(text) || !CLAN_SCOPE.test(text)) return null;
    return {
        intent: 'clan_history',
        confidence: 0.86,
        entities: {},
    };
}

const CAPABILITIES = words(
    '\\b(?:bạn|trợ lý|ai) (?:có thể )?(?:làm được|giúp được|biết) (?:những )?gì\\b'
    + '|\\bhướng dẫn\\b.*\\b(?:sử dụng|dùng)\\b|^bạn làm được gì\\b|\\bcó thể làm gì\\b',
);
const GREETING = words('^(?:chào|xin chào|hello|hi|cảm ơn|thank|thanks|bạn là ai|trợ lý làm được gì)\\b');

function parseGeneralChat(message) {
    const text = stripQuestionNoise(message);
    if (CAPABILITIES.test(text)) {
        return { intent: 'general_chat', confidence: 0.8, entities: { topic: 'capabilities' } };
    }
    if (!GREETING.test(text)) return null;
    return {
        intent: 'general_chat',
        confidence: 0.78,
        entities: {},
    };
}

module.exports = {
    parseSelfIdentity,
    parseClanInfo,
    parseClanHistory,
    parseGeneralChat,
};
