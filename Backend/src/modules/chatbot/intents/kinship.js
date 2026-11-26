// Parser ý định đọc chữ có dấu (bước L8): so hai người, cách gọi, quan hệ với người hỏi, người thân gần nhất.
// Bản cũ (bỏ dấu) ở legacy/kinship.js; intentParserService chọn bản theo cờ CHATBOT_ACCENT_FIRST.
// parseKinshipLookup giữ bản ở legacy/kinship.js: bản đó đã đọc chữ có dấu qua kinshipTermService (bước L5)
// và có xử lý riêng cho "ba co" không dấu; chuyển nốt ở lượt sau.
const { sentenceMode } = require('../text/vietnameseText');
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail, isSelf } = require('./accentMatch');
const { parseKinshipLookup } = require('./legacy/kinship');

const PAIR = words(
    '^(?<left>.+?) (?:với|và) (?<right>.+?) (?:là gì của nhau|ai là anh(?: ai là em)?|ai lớn hơn|ai nhỏ hơn|có quan hệ gì'
    + '|quan hệ (?:thế nào|ra sao|gì)|là họ hàng gì|có họ hàng gì không|có họ với nhau không)(?: với nhau)?$',
);
const RELATION_WORD = words('\\bquan hệ\\b');
const AND = words(' và ');
const SURNAME = words('\\b(?:nguyễn|trần|lê|phạm|hoàng|huỳnh|võ|vũ|đặng|bùi|đỗ|ngô|dương)\\b');
const RELATION_TAIL = words(' có quan hệ gì.*$');

function parseCompareRelationship(message) {
    const text = stripQuestionNoise(message);
    const pair = PAIR.match(text);
    if (pair) {
        const side = (value) => (isSelf(value) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(value) });
        const left = side(pair.groups.left);
        const right = side(pair.groups.right);
        if (!(left.self && right.self)) {
            return {
                intent: 'compare_relationship',
                confidence: 0.9,
                entities: { personAName: left.names, personBName: right.names, personASelf: left.self, personBSelf: right.self },
            };
        }
    }
    const and = RELATION_WORD.test(text) ? AND.match(text) : null;
    if (!and) return null;
    // "Quan hệ giữa Trần Văn A và ...": bỏ phần trước họ của người thứ nhất.
    const head = text.slice(0, and.start);
    const surname = SURNAME.match(head);
    const left = surname ? head.slice(surname.start) : head;
    const right = cutTail(text.slice(and.end), RELATION_TAIL);
    if (!left.trim() || !right.trim()) return null;
    return {
        intent: 'compare_relationship',
        confidence: 0.9,
        entities: {
            personAName: makeNameAlternatives(left),
            personBName: makeNameAlternatives(right),
        },
    };
}

const CALL_TERM = words('\\b(?:gọi|xưng hô) (?<target>.+?) (?:bằng|là) gì');
const THIS_PERSON = words('^người này$');

// "Tôi gọi ông Bình là gì?" Bản cũ chỉ nhận chữ "gì" có dấu, nên câu không dấu vẫn để parser khác xử lý.
function parseCallTermQuestion(message) {
    const text = stripQuestionNoise(message);
    const found = sentenceMode(text) === 'accented' ? CALL_TERM.match(text) : null;
    if (!found) return null;
    const target = THIS_PERSON.test(found.groups.target) ? '' : found.groups.target.trim();
    return {
        intent: 'find_relationship',
        confidence: 0.78,
        entities: {
            targetName: target ? makeNameAlternatives(target) : [],
            source: target ? 'current_member' : 'selected_person',
        },
    };
}

// Cách gọi vợ/chồng của anh chị em cha mẹ hoặc của chính mình, theo cấu trúc quan hệ (không cần dữ liệu gia phả).
const SPOUSE_CALL_TERMS = {
    'vợ|anh trai|cha': { term: 'bác gái (còn gọi là bác dâu)', phrase: 'vợ của anh trai bố' },
    'vợ|em trai|cha': { term: 'thím', phrase: 'vợ của em trai bố' },
    'chồng|chị gái|cha': { term: 'bác (bác rể)', phrase: 'chồng của chị gái bố' },
    'chồng|em gái|cha': { term: 'dượng (chồng của cô)', phrase: 'chồng của em gái bố' },
    'vợ|anh trai|mẹ': { term: 'mợ', phrase: 'vợ của anh trai mẹ' },
    'vợ|em trai|mẹ': { term: 'mợ', phrase: 'vợ của em trai mẹ' },
    'chồng|chị gái|mẹ': { term: 'dượng (chồng của dì)', phrase: 'chồng của chị gái mẹ' },
    'chồng|em gái|mẹ': { term: 'dượng (chồng của dì)', phrase: 'chồng của em gái mẹ' },
    'vợ|anh trai|tôi': { term: 'chị dâu', phrase: 'vợ của anh trai bạn' },
    'vợ|em trai|tôi': { term: 'em dâu', phrase: 'vợ của em trai bạn' },
    'chồng|chị gái|tôi': { term: 'anh rể', phrase: 'chồng của chị gái bạn' },
    'chồng|em gái|tôi': { term: 'em rể', phrase: 'chồng của em gái bạn' },
};
const SPOUSE_SIBLING_CALL = words(
    '^(?<spouse>vợ|chồng) (?:của )?(?<sibling>anh trai|em trai|chị gái|em gái) (?:của )?(?<owner>bố|cha|mẹ|tôi|mình)(?: tôi| mình)?'
    + ' (?:gọi là gì|gọi bằng gì|xưng hô thế nào|xưng hô ra sao|là gì)$',
);
// Đưa chữ đã gõ (có dấu hoặc không) về đúng một khóa của SPOUSE_CALL_TERMS.
const CANONICAL = [
    ['vợ', words('^vợ$')], ['chồng', words('^chồng$')],
    ['anh trai', words('^anh trai$')], ['em trai', words('^em trai$')],
    ['chị gái', words('^chị gái$')], ['em gái', words('^em gái$')],
    ['cha', words('^(?:bố|cha)$')], ['mẹ', words('^mẹ$')], ['tôi', words('^(?:tôi|mình)$')],
];
const canonical = (value) => (CANONICAL.find(([, form]) => form.test(value)) || [null])[0];

// "Vợ của anh trai bố tôi thì gọi là gì?" -> bác gái.
function parseKinshipCallTerm(message) {
    const found = SPOUSE_SIBLING_CALL.match(stripQuestionNoise(message));
    if (!found) return null;
    const { spouse, sibling, owner } = found.groups;
    const entry = SPOUSE_CALL_TERMS[[spouse, sibling, owner].map(canonical).join('|')];
    if (!entry) return null;
    return { intent: 'kinship_call_term', confidence: 0.84, entities: { term: entry.term, phrase: entry.phrase } };
}

const RELATION_TO_ME = words('^(?<name>.+?) là gì của (?:{self}|con|em|cháu)$');

function parseRelationshipToCurrentUser(message) {
    const found = RELATION_TO_ME.match(stripQuestionNoise(message));
    if (!found) return null;
    return {
        intent: 'find_relationship',
        confidence: 0.92,
        entities: {
            targetName: makeNameAlternatives(found.groups.name),
            source: 'current_member',
        },
    };
}

const RELATIVES = words('\\b(?:quan hệ|họ hàng|người thân)\\b');
const NEAREST = words('\\b(?:gần nhất|thân nhất|gần gũi nhất)\\b');
const ME = words('\\b(?:tôi|mình|tui)\\b');

// "Ai quan hệ gần nhất với tôi?", "Người thân gần nhất của tôi là ai?"
function parseNearestRelatives(message) {
    const text = stripQuestionNoise(message);
    if (!RELATIVES.test(text) || !NEAREST.test(text) || !ME.test(text)) return null;
    return { intent: 'nearest_relatives', confidence: 0.8, entities: {} };
}

module.exports = {
    parseCompareRelationship,
    parseCallTermQuestion,
    parseKinshipCallTerm,
    parseRelationshipToCurrentUser,
    parseKinshipLookup,
    parseNearestRelatives,
};
