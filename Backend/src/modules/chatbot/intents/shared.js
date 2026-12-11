// Hằng và hàm dùng chung cho các parser ý định ở intents/. Chuyển nguyên văn từ intentParserService.js (bước L7).
const { cleanHumanName } = require('../memberSearchService');

const SELF_WORD_PATTERN = '(?:tôi|toi|mình|minh|tui|tớ)';
const TITLE_WORDS = /^(ông|bà|anh|chị|em|cô|chú|bác|cậu|dì|mợ|thím|dượng|cháu|cụ|ong|ba|chi|co|chu|bac|cau|di|chau|cu)\s+/i;

const COUPLE_PREFIX = /^(?:vợ chồng|vo chong)\s+(?!tôi|toi|mình|minh|và|va)/i;

// Từ một chữ đứng trước "là ai" mà không phải tên người.
const NOT_A_NAME = /^(đây|day|kia|đó|do|này|nay|ấy|ay|nó|no|hắn|han|mày|may|tao|bot|ai|gì|gi)$/;

function stripQuestionNoise(value) {
    return String(value || '')
        .replace(/[?!.]+$/g, '')
        .replace(/^(cho tôi hỏi|toi hoi|hỏi|hoi|xin hỏi|xin hoi)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function makeNameAlternatives(raw) {
    const original = stripQuestionNoise(raw);
    const cleaned = cleanHumanName(original);
    // "ông Bình", "bà Lan": thêm tên không kèm danh xưng để tìm được người có tên đầy đủ.
    const withoutTitle = original.replace(TITLE_WORDS, '').trim();
    // "vợ chồng chú Nam có mấy con": hỏi theo người được gọi tên trong cặp vợ chồng.
    const ofCouple = COUPLE_PREFIX.test(original) ? makeNameAlternatives(original.replace(COUPLE_PREFIX, '')) : [];
    return [...new Set([cleaned, original, withoutTitle, ...ofCouple].filter(Boolean))];
}

module.exports = {
    SELF_WORD_PATTERN,
    TITLE_WORDS,
    NOT_A_NAME,
    stripQuestionNoise,
    makeNameAlternatives,
};
