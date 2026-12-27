// Hội thoại nối tiếp, làm trên câu chữ trước khi phân tích ý định:
//   - đại từ "ông ấy/bà ấy/người đó…" -> tên người vừa được hỏi tới (xét giới tính);
//   - câu lược "Thế còn X?", "Còn con của ông ấy?" -> câu đầy đủ dựa trên câu trước;
//   - đang hỏi lại vì trùng tên: hiểu "1", "người thứ hai", "sinh 1965", tên người.

const { findPronoun, resolvePronounPerson, rewritePronoun, coupleFollowUp } = require('./conversationPronouns');
const { matchLevel } = require('./text/vietnameseText');
const { pattern } = require('./text/pattern');
const { chooseOption } = require('./clarificationService');
const { plainTermToKey, hasVietnameseDiacritics } = require('./kinshipTermService');

// Mẫu viết có dấu (text/pattern): câu có dấu khớp mức 1-2, câu không dấu khớp mức 3.
const ELLIPSIS_PREFIX = pattern('^(?:thế còn|vậy còn|còn) (?<rest>.+?)(?: (?:thì sao|thì thế nào|thì|nữa))?\\s*[?.!]*$');
const ELLIPSIS_SUFFIX = pattern('^(?<rest>.+?) (?:thì sao|thì thế nào)\\s*[?.!]*$');
// "Vậy con của ông ấy là ai?": từ nối đứng đầu câu hỏi đầy đủ ("thế hệ", "thế nào" không phải từ nối).
const CONNECTIVE = pattern('^(?:vậy thì|thế thì|vậy|thế)(?! (?:hệ|giới|nào|kỷ|mà)\\b),? (?<rest>.+)$');
// "Còn ông ấy mất năm nào?": "còn" nối câu. "Còn sống không", "còn mấy ngày nữa" thì "còn" thuộc phần hỏi.
const STILL_LINK = pattern('^còn (?!(?:sống|bao|mấy|ai|những|lại|không|nữa|khoảng|chừng|đúng|đủ|thiếu|trẻ|tại)\\b)(?<rest>.+)$');
const KIN_OF_NAMED = pattern('^{kin} (?:ông|bà|cụ|bác|chú|cô|cậu|dì|anh|chị) (?<name>\\p{L}+(?: \\p{L}+){0,3})$|^{kin} (?<full>\\p{L}+(?: \\p{L}+){1,4})$'); // "Còn em gái ông Sang?"
const FULL_QUESTION = pattern('\\b(?:là ai|tên gì|ai|không|bao nhiêu|mấy|năm nào|ngày nào|ở đâu|sống)\\b');
const HAS_OF = pattern('\\bcủa\\b');
const BARE_KIN = pattern('^{kin}$');
const LEADING_KIN = pattern('^{kin}(?<of> của)? '); // "Vợ của X…" hoặc "Chồng X…" (không "của") khi ngay sau là người được hỏi
const { childFollowUp } = require('./childQuestions');
const { listFollowUp } = require('./listFollowUp');

const LINK_WORD = pattern('^(?:vậy|thế) (?<rest>.+)$');
const withoutLink = (rest) => { const found = LINK_WORD.match(rest); return found && !found.plainMatch ? found.groups.rest : rest; }; // "Vậy mẹ ông ấy thì sao?"

// "Thế còn Đinh Văn Bình?" -> phần còn lại ("Đinh Văn Bình"); null nếu không phải câu lược.
function detectEllipsis(message) {
    const text = String(message || '').normalize('NFC').trim();
    const match = ELLIPSIS_PREFIX.match(text) || ELLIPSIS_SUFFIX.match(text);
    if (!match) return null;
    const rest = withoutLink(match.groups.rest.trim());
    if (!rest || rest.split(/\s+/).length > 8 || FULL_QUESTION.match(rest)) return null; // "còn sống không" là câu đầy đủ
    return rest;
}

function replaceInsensitive(text, search, replacement) {
    const index = String(text).toLocaleLowerCase('vi-VN').indexOf(String(search).toLocaleLowerCase('vi-VN'));
    if (index < 0) return null;
    return `${text.slice(0, index)}${replacement}${text.slice(index + search.length)}`;
}

// "Còn vợ thì sao?": giữ phần hỏi của câu trước, thay người được hỏi bằng vợ của người đó.
function rewriteBareKin(rawRest, memory) {
    const question = memory?.lastQuestion;
    // "con vo thi sao" sau câu có dấu: ghép "vợ" (một nghĩa) chứ không ghép "vo" vào câu có dấu; "ba" hai nghĩa giữ nguyên.
    const rest = question && hasVietnameseDiacritics(question) && !hasVietnameseDiacritics(rawRest) ? plainTermToKey(rawRest) || rawRest : rawRest;
    const previous = question ? LEADING_KIN.match(question) : null, focus = memory?.lastFocusText;
    const ownerNext = previous && !previous.groups.of && focus && question.slice(previous.end).toLocaleLowerCase('vi-VN').startsWith(focus.toLocaleLowerCase('vi-VN'));
    if (previous && (previous.groups.of || ownerNext)) return `${rest}${previous.groups.of ? '' : ' của'}${question.slice(previous.spans.kin.end)}`;
    if (!question || !focus || BARE_KIN.match(focus)) return null;
    return replaceInsensitive(question, focus, `${rest} của ${focus}`) || `${rest} của ${focus} là ai?`;
}

// Sau “Con cả của ong binh là ai?”, giữ tên đầy đủ đã tra được, không ghép “con cả của vợ …”.
const CHILD_LOOKUP = pattern('^con (?:{eldest}|út|dâu) của (?<owner>.+?) {ask:who}[?.!]*$');
const TITLED_OWNER = pattern('^{title} (?<name>.+)$');
const CHILD_RANK = pattern('^con (?:{eldest}|út)$');
const UNCLEAR_CHILD = pattern('^con đầu$');
function afterChildLookup(rest, memory) {
    const subject = memory?.lastSubject;
    if (!subject?.id || !subject.name || !memory.lastQuestion) return null;
    const raw = CHILD_LOOKUP.match(memory.lastQuestion)?.groups.owner;
    const owner = raw && (TITLED_OWNER.match(raw)?.groups.name || raw);
    if (!owner || !matchLevel(owner, subject.name.split(' ').slice(-owner.split(' ').length).join(' '))) return null;
    if (UNCLEAR_CHILD.match(rest)?.plainMatch) return { message: `${rest} la ai?`, kind: 'child' };
    if (!CHILD_RANK.match(rest) && !BARE_KIN.match(rest)) return null;
    const term = hasVietnameseDiacritics(rest) ? rest : plainTermToKey(rest);
    return term ? { message: `${term} của ${subject.name} là ai?`, kind: 'relation', subject } : null;
}

// Câu lược -> câu đầy đủ. memory.lastQuestion: câu trước (đã thay đại từ); memory.lastFocusText: tên/xưng hô trong câu đó.
function rewriteEllipsis(message, memory) {
    const child = childFollowUp(message, memory?.lastSubject);
    if (child) return child;
    const listed = listFollowUp(message, memory);
    if (listed) return { ...listed, kind: 'list' };
    const couple = coupleFollowUp(message, memory);
    if (couple) return couple;
    const rest = detectEllipsis(message);
    if (!rest) {
        const text = String(message || '').normalize('NFC').trim();
        const still = STILL_LINK.match(text);
        const connective = CONNECTIVE.match(text) || (still && !still.plainMatch ? still : null); // không dấu: "con" có thể là người con
        return connective && FULL_QUESTION.match(connective.groups.rest) ? { message: connective.groups.rest, kind: 'connective' } : null;
    }
    const pronoun = findPronoun(rest);
    if (pronoun?.end === rest.length && BARE_KIN.match(rest.slice(0, pronoun.start).trim())) return { message: `${rest} là ai?`, kind: 'relation' };
    const named = KIN_OF_NAMED.match(rest);
    if (named && /^\p{Lu}/u.test(named.groups.name || named.groups.full)) return { message: `${rest} là ai?`, kind: 'relation' };
    if (HAS_OF.match(rest)) return { message: `${rest} là ai?`, kind: 'relation' }; // "Còn con của ông ấy?"
    const fromChild = afterChildLookup(rest, memory);
    if (fromChild) return fromChild;
    const kin = BARE_KIN.match(rest) ? rewriteBareKin(rest, memory) : null;
    if (kin) return { message: kin, kind: 'relation' };
    const replaced = memory?.lastQuestion && memory?.lastFocusText ? replaceInsensitive(memory.lastQuestion, memory.lastFocusText, rest) : null;
    if (replaced) return { message: replaced, kind: 'substitute' };
    return BARE_KIN.match(rest) && memory?.lastSubject?.name ? { message: `${rest} của ${memory.lastSubject.name} là ai?`, kind: 'relation' } : null;
}

// Chọn theo thứ tự, năm sinh hoặc tên. Nhiều người khớp như nhau thì trả null.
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
