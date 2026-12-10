// Hội thoại nối tiếp, làm trên câu chữ trước khi phân tích ý định:
//   - đại từ "ông ấy/bà ấy/người đó…" -> tên người vừa được hỏi tới (xét giới tính);
//   - câu lược "Thế còn X?", "Còn con của ông ấy?" -> câu đầy đủ dựa trên câu trước;
//   - đang hỏi lại vì trùng tên: hiểu "1", "người thứ hai", "sinh 1965", tên người.
// Mọi hàm ở đây là hàm thuần để dễ kiểm thử.

const { findPronoun, resolvePronounPerson, rewritePronoun } = require('./conversationPronouns');
const { pattern } = require('./text/pattern');

const SELECTION_ORDINALS = new Map([
    ['dau tien', 1], ['thu nhat', 1], ['nhat', 1], ['thu hai', 2], ['hai', 2], ['thu ba', 3], ['ba', 3],
    ['thu tu', 4], ['tu', 4], ['thu nam', 5], ['nam', 5],
]);

function stripDiacritics(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

// Mẫu viết có dấu (text/pattern): câu có dấu khớp mức 1-2, câu không dấu khớp mức 3.
const ELLIPSIS_PREFIX = pattern('^(?:thế còn|vậy còn|còn) (?<rest>.+?)(?: (?:thì sao|thì thế nào|thì|nữa))?\\s*[?.!]*$');
const ELLIPSIS_SUFFIX = pattern('^(?<rest>.+?) (?:thì sao|thì thế nào)\\s*[?.!]*$');
// "Vậy con của ông ấy là ai?": từ nối đứng đầu câu hỏi đầy đủ ("thế hệ", "thế nào" không phải từ nối).
const CONNECTIVE = pattern('^(?:vậy thì|thế thì|vậy|thế)(?! (?:hệ|giới|nào|kỷ|mà)\\b),? (?<rest>.+)$');
const FULL_QUESTION = pattern('\\b(?:là ai|tên gì|không|bao nhiêu|mấy|năm nào|ngày nào|ở đâu|sống)\\b');
const HAS_OF = pattern('\\bcủa\\b');
const BARE_KIN = pattern('^{kin}$');
const LEADING_KIN = pattern('^{kin} của ');

// "Thế còn Đinh Văn Bình?" -> phần còn lại ("Đinh Văn Bình"); null nếu không phải câu lược.
function detectEllipsis(message) {
    const text = String(message || '').normalize('NFC').trim();
    const match = ELLIPSIS_PREFIX.match(text) || ELLIPSIS_SUFFIX.match(text);
    if (!match) return null;
    const rest = match.groups.rest.trim();
    if (!rest || rest.split(/\s+/).length > 8 || FULL_QUESTION.match(rest)) return null; // "còn sống không" là câu đầy đủ
    return rest;
}

function replaceInsensitive(text, search, replacement) {
    const index = String(text).toLocaleLowerCase('vi-VN').indexOf(String(search).toLocaleLowerCase('vi-VN'));
    if (index < 0) return null;
    return `${text.slice(0, index)}${replacement}${text.slice(index + search.length)}`;
}

// "Còn vợ thì sao?": sau "Con của Đinh Văn Lâm là ai?" -> "vợ của Đinh Văn Lâm là ai?";
// sau "Đinh Văn Lâm sinh năm nào?" -> "vợ của Đinh Văn Lâm sinh năm nào?" (giữ phần hỏi của câu trước);
// sau "Ông nội tôi là ai?" để thay như thường.
function rewriteBareKin(rest, memory) {
    const question = memory?.lastQuestion;
    const previous = question ? LEADING_KIN.match(question) : null;
    if (previous) return `${rest}${question.slice(previous.spans.kin.end)}`;
    const focus = memory?.lastFocusText;
    if (!question || !focus || BARE_KIN.match(focus)) return null;
    return replaceInsensitive(question, focus, `${rest} của ${focus}`) || `${rest} của ${focus} là ai?`;
}

// Câu lược -> câu đầy đủ. memory.lastQuestion: câu trước (đã thay đại từ); memory.lastFocusText: tên/xưng hô trong câu đó.
function rewriteEllipsis(message, memory) {
    const rest = detectEllipsis(message);
    if (!rest) {
        const connective = CONNECTIVE.match(String(message || '').normalize('NFC').trim());
        return connective && FULL_QUESTION.match(connective.groups.rest) ? { message: connective.groups.rest, kind: 'connective' } : null;
    }
    if (HAS_OF.match(rest)) return { message: `${rest} là ai?`, kind: 'relation' }; // "Còn con của ông ấy?"
    const kin = BARE_KIN.match(rest) ? rewriteBareKin(rest, memory) : null;
    if (kin) return { message: kin, kind: 'relation' };
    const replaced = memory?.lastQuestion && memory?.lastFocusText ? replaceInsensitive(memory.lastQuestion, memory.lastFocusText, rest) : null;
    if (replaced) return { message: replaced, kind: 'substitute' };
    return BARE_KIN.match(rest) && memory?.lastSubject?.name ? { message: `${rest} của ${memory.lastSubject.name} là ai?`, kind: 'relation' } : null;
}

// Chọn ứng viên khi đang hỏi lại: số thứ tự, "người thứ hai", năm sinh, hoặc tên/mô tả. Trả id hoặc null.
function selectCandidate(message, candidates = []) {
    if (!candidates.length) return null;
    const text = stripDiacritics(message).replace(/[?.,!:]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text || text.split(' ').length > 10) return null;
    const cleaned = text.replace(/^(chon|toi chon|nguoi|la|so)\s+/g, '').replace(/^(nguoi|so)\s+/, '').trim();
    const number = cleaned.match(/^(\d{1,2})$/);
    if (number) return candidates[Number(number[1]) - 1]?.id || null;
    if (SELECTION_ORDINALS.has(cleaned)) return candidates[SELECTION_ORDINALS.get(cleaned) - 1]?.id || null;
    const year = text.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
    if (year) {
        const byYear = candidates.filter((item) => String(item.description || item.birthYear || '').includes(year[1]) || Number(item.birthYear) === Number(year[1]));
        if (byYear.length === 1) return byYear[0].id;
    }
    // Theo từ khóa trong mô tả ("con bà Lê Thị Cúc" -> lê, thị, cúc), bỏ các từ đệm.
    const STOP_WORDS = new Set(['con', 'ba', 'ong', 'cua', 'nguoi', 'chon', 'toi', 'la', 'va', 'cu', 'anh', 'chi', 'em', 'co', 'chu', 'bac', 'sinh', 'doi', 'nam', 'cai']);
    const tokens = text.split(' ').filter((token) => token.length > 1 && !STOP_WORDS.has(token));
    if (!tokens.length) return null;
    const byText = candidates.filter((item) => {
        const description = stripDiacritics(item.description || item.name || '');
        return tokens.every((token) => new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`).test(description));
    });
    return byText.length === 1 ? byText[0].id : null;
}

// Chữ trong câu dùng để chỉ người được hỏi (để câu lược thay đúng chỗ).
function findFocusText(message, candidates = []) {
    const text = String(message || '');
    const lower = text.toLocaleLowerCase('vi-VN');
    for (const candidate of candidates.filter(Boolean)) {
        const value = String(candidate).trim();
        if (!value) continue;
        const index = lower.indexOf(value.toLocaleLowerCase('vi-VN'));
        if (index >= 0) return text.slice(index, index + value.length);
    }
    return null;
}

module.exports = {
    findPronoun,
    resolvePronounPerson,
    rewritePronoun,
    detectEllipsis,
    rewriteEllipsis,
    selectCandidate,
    findFocusText,
};
