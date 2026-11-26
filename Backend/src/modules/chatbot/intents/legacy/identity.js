// Parser ý định: người hỏi là ai, thông tin và lịch sử dòng họ, chào hỏi. Chuyển nguyên văn từ intentParserService.js (bước L7); bản cũ, giữ tới L14.
const { normalizeText } = require('../../memberSearchService');
const { stripQuestionNoise } = require('../shared');
const { normalizeSynonyms } = require('./normalize');

function parseSelfIdentity(message) {
    const normalized = normalizeSynonyms(message);
    if (
        normalized === 'toi la ai trong gia pha' ||
        normalized === 'toi la ai' ||
        normalized.includes('toi dang la ai') ||
        normalized.includes('thong tin cua toi')
    ) {
        return {
            intent: 'self_identity',
            confidence: 0.9,
            entities: {},
        };
    }
    return null;
}

// "Nhà thờ họ ở đâu?", "Ai là trưởng họ?"
function parseClanInfo(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    if (/\b(nha tho|tu duong)\b/.test(normalized) && /\b(o dau|dia chi|nam o|cho nao|tai dau|nam dau)\b/.test(normalized)) {
        return { intent: 'clan_info', confidence: 0.88, entities: { field: 'hall' } };
    }
    if (/\b(truong ho|toc truong|truong toc|truong chi)\b/.test(normalized)) {
        return { intent: 'clan_info', confidence: 0.86, entities: { field: 'head' } };
    }
    // Chức vụ, thành tích, "dâu trưởng": gia phả chưa có trường dữ liệu này, trả lời rõ thay vì "chưa hiểu".
    const inClan = /\b(dong ho|ho toc|ho minh|ho nha|nha minh|nha toi|gia pha|dong toc)\b/.test(normalized);
    if (inClan && /\b(lam quan|quan to|chuc vu|chuc sac|thanh dat|noi tieng|lam to|giau nhat)\b/.test(normalized)) {
        return { intent: 'clan_info', confidence: 0.7, entities: { field: 'notable' } };
    }
    if (inClan && /\b(dau truong|dau ca|con dau truong)\b/.test(normalized)) {
        return { intent: 'clan_info', confidence: 0.7, entities: { field: 'eldest_daughter_in_law' } };
    }
    return null;
}

function parseClanHistory(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    const asksHistory = /\b(lich su|nguon goc|truyen thong|tu dau|xuat xu|gioi thieu|thong tin|noi ve gi|la gi)\b/.test(normalized);
    const inClanScope = /\b(dong ho|ho toc|gia pha|dong toc|gia pha nay|dong ho nay)\b/.test(normalized);
    if (!asksHistory || !inClanScope) return null;
    return {
        intent: 'clan_history',
        confidence: 0.86,
        entities: {},
    };
}

function parseGeneralChat(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    if (/\b(ban|tro ly|ai)\s+(co the\s+)?(lam duoc|giup duoc|biet)\s+(nhung\s+)?gi\b|\bhuong dan\b.*\b(su dung|dung)\b|^ban lam duoc gi\b|\bco the lam gi\b/.test(normalized)) {
        return { intent: 'general_chat', confidence: 0.8, entities: { topic: 'capabilities' } };
    }
    if (!/^(chao|xin chao|hello|hi|cam on|thank|thanks|ban la ai|tro ly lam duoc gi)\b/.test(normalized)) return null;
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
