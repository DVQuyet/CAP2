// Thông tin của người thân của một người khác: "Vợ của Đinh Văn Lâm sinh năm nào?", "Con trai của Đinh Văn Lâm
// quê ở đâu?", "vo cua dinh van lam sinh nam nao"; và chuỗi xưng hô của chính người hỏi: "Vợ của ông nội tôi sinh năm nào?".
// Đọc chữ có dấu (accentMatch), dùng ở cả hai chế độ cờ CHATBOT_ACCENT_FIRST; không bỏ dấu.
// Trả { intent: 'person_info', subtype, entities, relationOf? }: relationOf.keys là chuỗi xưng hô đi từ người chủ
// ("con trai của vợ của X" -> ['vợ', 'con trai']). Handler thông tin người (dataIntentHandlers) tra và che liên hệ như cũ.
const { splitKinshipTerms } = require('../kinshipTermService');
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words } = require('./accentMatch');
const { PERSON_FIELDS, personTarget } = require('./person');

const OF_WORD = words('\\bcủa\\b');
const COUNTING = words('\\b(?:bao nhiêu|mấy|số lượng|tổng số|thống kê|đếm)\\b');
const OF_ONLY = words('^của$');
const SELF_WORDS = words('^(?:tôi|mình|tui|tớ)$');
const PRONOUN_WORDS = words('^(?:ấy|đó|này|kia|họ|nó)$');
// Cách gọi không trùng danh xưng trước tên ("Bà Nguyễn Thị Hoa" là tên, "Vợ Đinh Văn Lâm" là vợ của ông Lâm).
const NOT_A_TITLE = new Set(['vợ', 'chồng', 'con', 'con trai', 'con gái', 'cha', 'mẹ', 'cha mẹ']);

// Phần trước tên chỉ gồm các cách gọi nối bằng "của" ("con trai của vợ của"); "nhánh của ông Bình" thì không.
function kinOnlyPrefix(target, terms, ownerWordCount) {
    const tokens = target.split(/\s+/);
    const prefix = tokens.slice(0, tokens.length - ownerWordCount).filter((word) => !OF_ONLY.test(word));
    const spoken = terms.flatMap((term) => term.text.split(/\s+/));
    return prefix.length === spoken.length && prefix.every((word, index) => word.toLocaleLowerCase('vi-VN') === spoken[index].toLocaleLowerCase('vi-VN'));
}

// Phần cuối của target có đúng `count` chữ, giữ nguyên chữ hoa và dấu của câu gốc.
function lastWords(target, count) {
    const tokens = target.split(/\s+/);
    return tokens.slice(tokens.length - count).join(' ');
}

function parseRelatedPersonInfo(message) {
    const text = stripQuestionNoise(message);
    const subtype = (PERSON_FIELDS.find(([, pattern]) => pattern.test(text)) || [null])[0];
    if (!subtype || COUNTING.test(text)) return null;
    const target = personTarget(text);
    if (!target) return null;
    const { terms, rest } = splitKinshipTerms(target);
    if (!terms.length || terms.some((term) => term.keys.length !== 1)) return null;
    const hasOf = OF_WORD.test(target);
    // Chuỗi xưng hô của chính người hỏi ("vợ của ông nội tôi"): handler đi đường resolveKinshipReference sẵn có.
    if (rest.length && rest.every((word) => SELF_WORDS.test(word))) {
        if (!hasOf || terms.length < 2) return null; // "bố tôi", "Bố của tôi": parser thông tin người đã hiểu
        return { intent: 'person_info', confidence: 0.8, subtype, entities: [target] };
    }
    // Người chủ phải là họ tên (từ hai chữ), không phải đại từ ("bà ấy" do bước thay đại từ lo).
    if (rest.length < 2 || rest.some((word) => PRONOUN_WORDS.test(word) || SELF_WORDS.test(word))) return null;
    if (!hasOf && !NOT_A_TITLE.has(terms[0].keys[0])) return null;
    if (!kinOnlyPrefix(target, terms, rest.length)) return null;
    const owner = lastWords(target, rest.length);
    return {
        intent: 'person_info',
        confidence: 0.8,
        subtype,
        entities: makeNameAlternatives(owner),
        relationOf: { keys: terms.map((term) => term.keys[0]).reverse(), label: terms.map((term) => term.keys[0]).join(' của ') },
    };
}

module.exports = { parseRelatedPersonInfo };
