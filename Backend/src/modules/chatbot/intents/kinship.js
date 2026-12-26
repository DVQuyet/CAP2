// Parser ý định đọc chữ có dấu (bước L8): so hai người, cách gọi, quan hệ với người hỏi, người thân gần nhất.
// parseKinshipLookup ở kinshipLookup.js (dùng chung cho hai chế độ).
const { sentenceMode } = require('../text/vietnameseText');
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail, isSelf } = require('./accentMatch');
const { parseKinshipLookup } = require('./kinshipLookup');
const { splitKinshipTerms } = require('../kinshipTermService');
const { TITLE_WORDS } = require('./shared');
const { splitShort } = require('./kinOfNameText');

const PAIR = words(
    '^(?<left>.+?) (?:với|và) (?<right>.+?) (?:là gì của nhau|ai là (?:anh|chị)(?:,? ai là em)?|ai lớn hơn|ai nhỏ hơn|có quan hệ gì'
    + '|quan hệ (?:thế nào|ra sao|gì)|là họ hàng gì|có họ hàng gì không|có họ với nhau không'
    + '|có phải (?:là )?(?:anh em|chị em|anh chị em)(?: ruột| họ)? không)(?: với nhau)?$',
);
const RELATION_WORD = words('\\bquan hệ\\b');
const AND = words(' và ');
const SURNAME = words('\\b(?:nguyễn|trần|lê|phạm|hoàng|huỳnh|võ|vũ|đặng|bùi|đỗ|ngô|dương)\\b');
const RELATION_TAIL = words(' có quan hệ gì.*$');
const NAMED_OF = words('^(?<left>.+?) là gì của (?<right>.+?)$');
const OF_WORD = words('\\bcủa\\b');
// "chú tôi", "ba mình": có người hỏi trong vế. "Minh" viết hoa là tên; "minh"/"toi" viết thường coi như "mình"/"tôi".
const SELF_TOKENS = new Set(['tôi', 'mình', 'tui', 'tớ']);
const PLAIN_SELF_TOKENS = new Set(['toi', 'minh']);
const hasSelfWord = (text) => text.split(' ').some((token) => SELF_TOKENS.has(token.toLowerCase()) || PLAIN_SELF_TOKENS.has(token));
// "chú út", "bác hai": danh xưng + thứ bậc là cách gọi, không phải tên người.
const TITLE_ORDER = words('^(?:ông|bà|cụ|anh|chị|em|cô|chú|bác|cậu|dì|mợ|thím|dượng) (?:cả|hai|ba|tư|năm|sáu|bảy|tám|chín|mười|út|trưởng)$');

// Một vế là họ tên (có thể kèm danh xưng "ông", "cụ"), không phải "tôi", không phải cách gọi như "bố tôi", "chú út".
function looksLikeName(value) {
    const text = String(value || '').trim();
    if (!text || isSelf(text) || hasSelfWord(text) || OF_WORD.test(text) || TITLE_ORDER.test(text)) return false;
    // Chỉ xét chữ đầu: tên có thể chứa âm trùng cách gọi khi gõ không dấu ("ly thi mo" có "mo" = mợ).
    const head = text.replace(TITLE_WORDS, '').split(' ').filter(Boolean);
    const isTerm = (part) => {
        const { terms, rest } = splitKinshipTerms(part);
        return terms.length > 0 && rest.length === 0;
    };
    const twoWordTerm = (list) => list.length > 1 && isTerm(list.slice(0, 2).join(' '));
    // Xét cả câu gốc trước khi bỏ danh xưng: "bà nội", "ông ngoại" là cách gọi.
    return head.length > 0 && !isTerm(head[0]) && !twoWordTerm(head) && !twoWordTerm(text.split(' '));
}

// Một vế là cách gọi của người hỏi ("bố tôi", "chú tôi", "bà nội", "con trai của chị gái mẹ tôi"): mỗi từ xưng hô chỉ
// một nghĩa, phần còn lại chỉ là "tôi/mình". Tên giữ nguyên để resolveNamedPerson tra theo đồ thị (resolveKinshipReference).
function looksLikeOwnKin(value) {
    const text = String(value || '').trim();
    if (!text || isSelf(text) || TITLE_ORDER.test(text)) return false;
    const { terms, rest } = splitKinshipTerms(text);
    return terms.length > 0 && terms.every((term) => term.keys.length === 1)
        && rest.every((word) => SELF_TOKENS.has(word) || PLAIN_SELF_TOKENS.has(word));
}

// Cách gọi không kèm "tôi" ("bà nội") vẫn là của người hỏi: thêm "tôi" để bước tra theo đồ thị nhận ra.
const ownKinName = (value) => {
    const text = String(value).trim();
    if (hasSelfWord(text)) return text;
    return `${text} ${/[^\u0000-\u007f]/u.test(text) ? 'tôi' : 'toi'}`; // câu không dấu thêm "toi" cho đồng bộ
};
// "bố của Khôi", "vợ của chú Nam": cách gọi + tên người, giữ nguyên để kinOfName.js tra. "cô Út" viết hoa là tên.
const KIN_OF_NAME = words('^(?<relation>.+) của (?<owner>.+?)$');
const NAMED_ORDER = /^\S+ \p{Lu}\S*$/u;
function looksLikeKinOfName(value) {
    const found = KIN_OF_NAME.match(value)?.groups || splitShort(value);
    if (!found || !looksLikeName(found.owner)) return false;
    const { terms, rest } = splitKinshipTerms(found.relation);
    return terms.length > 0 && !rest.length && terms.every((term) => term.keys.length === 1);
}

function sideNames(value) {
    if (looksLikeName(value)) return makeNameAlternatives(value);
    if (looksLikeOwnKin(value)) return [ownKinName(value)];
    if (looksLikeKinOfName(value)) return [String(value).trim()];
    return TITLE_ORDER.test(value) && NAMED_ORDER.test(String(value).trim()) ? makeNameAlternatives(value) : null;
}

// "Trần Văn Nam là gì của Phạm Văn Cường?", "Chú tôi là gì của Phạm Văn Cường?": trả lời theo góc nhìn người đứng sau
// (personA), để câu đầu đọc đúng "Trần Văn Nam là … của Phạm Văn Cường". Vế sau là "tôi" thì để RELATION_TO_ME lo.
function parseNamedOf(text) {
    const found = NAMED_OF.match(text);
    if (!found) return null;
    const left = sideNames(found.groups.left);
    const right = sideNames(found.groups.right);
    if (!left || !right) return null;
    return {
        intent: 'compare_relationship',
        confidence: 0.88,
        entities: { personAName: right, personBName: left, personASelf: false, personBSelf: false },
    };
}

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
    const namedOf = parseNamedOf(text);
    if (namedOf) return namedOf;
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

const CALLER_FILLER = words(' (?:nên|phải|sẽ|thì|cần|có thể)$');

// "Tôi gọi ông Bình là gì?" Bản cũ chỉ nhận chữ "gì" có dấu, nên câu không dấu vẫn để parser khác xử lý.
// "Đinh Văn Phúc gọi Đinh Văn Bình là gì?": người gọi không phải "tôi" -> so hai người, trả lời theo góc nhìn người gọi
// (trước đây trả lời như "tôi gọi …", sai người).
function parseCallTermQuestion(message) {
    const text = stripQuestionNoise(message);
    const found = sentenceMode(text) === 'accented' ? CALL_TERM.match(text) : null;
    if (!found) return null;
    const target = THIS_PERSON.test(found.groups.target) ? '' : found.groups.target.trim();
    const caller = cutTail(text.slice(0, found.start).trim(), CALLER_FILLER).trim();
    if (caller && !isSelf(caller)) {
        const callerNames = sideNames(caller);
        const targetNames = target ? sideNames(target) : null;
        if (!callerNames || !targetNames) return null;
        return {
            intent: 'compare_relationship',
            confidence: 0.84,
            entities: { personAName: callerNames, personBName: targetNames, personASelf: false, personBSelf: false },
        };
    }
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

const RELATION_TO_ME = words('^(?<name>.+?) (?:là gì (?:của|với)|có (?:quan hệ|họ) gì với) (?:{self}|con|em|cháu)$');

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
