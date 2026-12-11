// Hội thoại nối tiếp, làm trên câu chữ trước khi phân tích ý định:
//   - đại từ "ông ấy/bà ấy/người đó…" -> tên người vừa được hỏi tới (xét giới tính);
//   - câu lược "Thế còn X?", "Còn con của ông ấy?" -> câu đầy đủ dựa trên câu trước;
//   - đang hỏi lại vì trùng tên: hiểu "1", "người thứ hai", "sinh 1965", tên người.
// Mọi hàm ở đây là hàm thuần để dễ kiểm thử.

const { findPronoun, resolvePronounPerson, rewritePronoun } = require('./conversationPronouns');
const { pattern } = require('./text/pattern');
const { chooseOption } = require('./clarificationService');
const { plainTermToKey, hasVietnameseDiacritics } = require('./kinshipTermService');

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
function rewriteBareKin(rawRest, memory) {
    const question = memory?.lastQuestion;
    // "con vo thi sao" sau câu có dấu: ghép "vợ" (một nghĩa) chứ không ghép "vo" vào câu có dấu; "ba" hai nghĩa giữ nguyên.
    const rest = question && hasVietnameseDiacritics(question) && !hasVietnameseDiacritics(rawRest) ? plainTermToKey(rawRest) || rawRest : rawRest;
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
// So khớp có dấu qua chooseOption (text/vietnameseText, ba mức): "Hóa" khác "Hòa", câu không dấu vẫn chọn được
// khi chỉ một người khớp; nhiều người khớp như nhau thì null (không đoán).
function selectCandidate(message, candidates = []) {
    const options = candidates.map((item) => ({
        id: item.id,
        label: item.name || '',
        hint: item.birthYear ? String(item.birthYear) : null,
        detail: item.description || null,
    }));
    const picked = chooseOption(message, options);
    return picked.status === 'chosen' ? picked.option.id : null;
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
