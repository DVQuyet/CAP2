// Parser ý định: một người có trong gia phả không, thông tin một người. Chuyển nguyên văn từ intentParserService.js (bước L7); bản cũ, giữ tới L14.
const { normalizeText } = require('../../memberSearchService');
const { splitKinshipTerms, normalizeAccented } = require('../../kinshipTermService');
const { PERSON_FIELD_PATTERNS, PERSON_FIELD_WORDS, nameBeforeField } = require('../personFields');
const { hasVietnameseMarks } = require('../../text/vietnameseText');
const lexicon = require('../../text/lexicon');
const { SELF_WORD_PATTERN, TITLE_WORDS, NOT_A_NAME, stripQuestionNoise, makeNameAlternatives } = require('../shared');
const { collapseSelfOf } = require('../selfOf');
const { cleanExtractedPersonName } = require('./normalize');

function parsePersonExists(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    if (/\b(co bao nhieu|bao nhieu|may|so luong|tong so|thong ke|dem)\b/.test(normalized)) return null;
    if (!/\b(co|tim|kiem tra|tra|ton tai)\b/.test(normalized)) return null;
    // Câu có dấu: phải có đúng chữ "có/tìm/tra" (không nhận "cô", "cố"). "... tôi tên gì" là hỏi tên một người thân.
    if (hasVietnameseMarks(message) && !/(^|\s)(có|tìm|kiểm tra|tra|tồn tại)(\s|$)/.test(normalizeAccented(message))) return null;
    if (/\b(toi|minh|tui) ten (la )?gi$/.test(normalized)) return null;
    // Câu hỏi về kỷ niệm/sự kiện/lịch không phải tra tên người.
    if (/\b(ky niem|ki niem|cau chuyen|su kien|lich|sinh nhat|gio)\b/.test(normalized)) return null;
    if (!/\b(gia pha|trong cay|cay|ten)\b/.test(normalized) && !/^co\s+.+\s+khong$/.test(normalized) && !/^tim\s+/.test(normalized)) return null;
    // "ai tên X", "người tên X": người dùng nói rõ đó là tên, cho phép tên một chữ ("Lan", "Hùng").
    const explicitName = /\b(ai|nguoi|nguoi nao)\s+(co\s+)?ten\b/.test(normalized);

    let name = normalized
        .replace(/^trong gia pha co\s+/i, '')
        .replace(/^gia pha co\s+/i, '')
        .replace(/^trong cay co\s+/i, '')
        .replace(/^cay co\s+/i, '')
        .replace(/^co\s+/i, '')
        .replace(/^tim\s+/i, '')
        .replace(/^(ai|nguoi nao|nguoi)\s+(co\s+)?ten\s+(la\s+)?/i, '')
        .replace(/\s+co trong (gia pha|cay).*$/i, '')
        .replace(/\s+trong (gia pha|cay).*$/i, '')
        .replace(/\s+khong$/i, '')
        .trim();
    name = cleanExtractedPersonName(name);
    if (!name) return null;
    if (name.split(/\s+/).length < 2 && !explicitName) return null;

    return {
        intent: 'person_exists',
        confidence: 0.9,
        entities: {
            targetName: makeNameAlternatives(name),
            rawName: name,
        },
    };
}

function parsePersonInfo(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    const field = (PERSON_FIELD_PATTERNS.find(([, pattern]) => pattern.test(normalized)) || [null])[0];
    const asksOverview = /\s(là ai|la ai)$/i.test(text) || /^(giới thiệu|gioi thieu|cho tôi biết về|cho toi biet ve)\s+/i.test(text);
    const asksInfo = Boolean(field) || /\b(thong tin|ghi chu)\b/.test(normalized) || asksOverview;
    if (!asksInfo) return null;

    let target = (nameBeforeField(text) || text)
        .replace(/^(cho\s+tôi\s+biết|cho\s+toi\s+biet|xem|hỏi|hoi|giới thiệu|gioi thieu)\s+(về\s+|ve\s+)?/i, '')
        .replace(new RegExp(`^${PERSON_FIELD_WORDS}\\s+(?:của|cua|về|ve)?\\s*`, 'i'), '')
        .replace(new RegExp(`\\s+${PERSON_FIELD_WORDS}.*$`, 'i'), '')
        .replace(/\s+(là ai|la ai|là gì|la gi|ở đâu|o dau|là năm nào|la nam nao|là ngày nào|la ngay nao|năm nào|nam nao|khi nào|khi nao|không|khong)$/i, '')
        .trim();
    target = collapseSelfOf(target.replace(/^(của|cua|về|ve)\s+/i, '').trim());
    if (new RegExp(`^${SELF_WORD_PATTERN}$`, 'i').test(target)) target = '';
    const normalizedTarget = normalizeText(target);
    if (/\b(nha tho|tu duong|dong ho|gia pha|ho toc|truong ho|truong chi|thuy to|to tien)\b/.test(normalizedTarget)) return null;
    if (/(^|\s)(của|cua)(\s|$)/i.test(target)) return null;
    if (target) {
        const { terms, rest } = splitKinshipTerms(target);
        const onlySelfWords = rest.every((word) => /^(tôi|toi|mình|minh|tui|tớ)$/i.test(word));
        if (terms.length && onlySelfWords && !field) return null;
    }

    if (asksOverview && !field) {
        // "X là ai": X phải là tên người (không phải đại từ hay từ xưng hô) — "Bạn là ai", "Ông nội tôi là ai" đã có parser khác.
        if (!target || /^(bạn|ban|em|anh|chị|chi|ông ấy|bà ấy|người đó|người này|họ|ai)$/i.test(target)) return null;
        if (/\b(thuy to|to tien|dong ho|gia pha|nha tho|truong ho|ho toc|truong chi)\b/.test(normalizeText(target))) return null;
        const { terms, rest } = splitKinshipTerms(target);
        if (terms.length && !rest.length) return null;
        const tokens = target.split(/\s+/);
        const word = normalizeAccented(target);
        const maybeName = word.length > 1 && !lexicon.isKnownWord(word) && !lexicon.isKeepWord(word) && !NOT_A_NAME.test(word);
        if (tokens.length < 2 && !TITLE_WORDS.test(`${target} `) && !maybeName) return null;
    }

    return {
        intent: 'person_info',
        confidence: target ? 0.82 : 0.72,
        subtype: field || (asksOverview ? 'overview' : null),
        entities: target ? makeNameAlternatives(target) : [],
    };
}

module.exports = {
    parsePersonExists,
    parsePersonInfo,
};
