// Parser ý định: so hai người, cách gọi, quan hệ với người hỏi, tra theo xưng hô, người thân gần nhất. Chuyển từ intentParserService.js (L7); giữ tới L14.
const { withRegionalSenses, regionalNote } = require('../../text/lexicon/regionalSenses');
const { normalizeText } = require('../../memberSearchService');
const { splitKinshipTerms, normalizeAccented } = require('../../kinshipTermService');
const { SELF_WORD_PATTERN, stripQuestionNoise, makeNameAlternatives } = require('../shared');
const { normalizeSynonyms } = require('./normalize');

function parseCompareRelationship(message) {
    const pairText = stripQuestionNoise(message);
    const pair = pairText.match(/^(.+?)\s+(?:với|voi|và|va)\s+(.+?)\s+(?:là gì của nhau|la gi cua nhau|ai là anh(?:\s+ai là em)?|ai la anh(?:\s+ai la em)?|ai lớn hơn|ai lon hon|ai nhỏ hơn|ai nho hon|có quan hệ gì|co quan he gi|quan hệ (?:thế nào|ra sao|gì)|quan he (?:the nao|ra sao|gi)|là họ hàng gì|la ho hang gi|có họ hàng gì không|co ho hang gi khong|có họ với nhau không|co ho voi nhau khong)(?:\s+(?:với nhau|voi nhau))?$/i);
    if (pair) {
        const side = (value) => (new RegExp('^' + SELF_WORD_PATTERN + '$', 'i').test(value.trim())
            ? { self: true, names: [] }
            : { self: false, names: makeNameAlternatives(value) });
        const left = side(pair[1]);
        const right = side(pair[2]);
        if (!(left.self && right.self)) {
            return {
                intent: 'compare_relationship',
                confidence: 0.9,
                entities: { personAName: left.names, personBName: right.names, personASelf: left.self, personBSelf: right.self },
            };
        }
    }
    const normalized = normalizeText(message);
    if (!normalized.includes('quan he') || !/\sva\s/.test(normalized)) return null;

    const text = stripQuestionNoise(message);
    const parts = text.split(/\s+và\s+|\s+va\s+/i);
    if (parts.length < 2) return null;

    const left = parts[0].replace(/^(.*?)(nguyễn|tran|trần|le|lê|pham|phạm|hoang|hoàng|huynh|huỳnh|vo|võ|vu|vũ|dang|đặng|bui|bùi|do|đỗ|ngo|ngô|duong|dương)/i, '$2');
    const right = parts.slice(1).join(' và ').replace(/\s+(có|co)\s+quan\s+hệ\s+gì.*$/i, '');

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

function parseCallTermQuestion(message) {
    const normalized = normalizeSynonyms(message);
    if (!normalized.includes('goi') && !normalized.includes('xung ho')) return null;
    const targetMatch = stripQuestionNoise(message).match(/(?:gọi|goi|xưng hô|xung ho)\s+(.+?)\s+(?:bằng|bang|là|la)\s+gì/i);
    if (!targetMatch) return null;
    const target = targetMatch[1].replace(/^(người này|nguoi nay)$/i, '').trim();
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
    'vo|anh trai|cha': { term: 'bác gái (còn gọi là bác dâu)', phrase: 'vợ của anh trai bố' },
    'vo|em trai|cha': { term: 'thím', phrase: 'vợ của em trai bố' },
    'chong|chi gai|cha': { term: 'bác (bác rể)', phrase: 'chồng của chị gái bố' },
    'chong|em gai|cha': { term: 'dượng (chồng của cô)', phrase: 'chồng của em gái bố' },
    'vo|anh trai|me': { term: 'mợ', phrase: 'vợ của anh trai mẹ' },
    'vo|em trai|me': { term: 'mợ', phrase: 'vợ của em trai mẹ' },
    'chong|chi gai|me': { term: 'dượng (chồng của dì)', phrase: 'chồng của chị gái mẹ' },
    'chong|em gai|me': { term: 'dượng (chồng của dì)', phrase: 'chồng của em gái mẹ' },
    'vo|anh trai|toi': { term: 'chị dâu', phrase: 'vợ của anh trai bạn' },
    'vo|em trai|toi': { term: 'em dâu', phrase: 'vợ của em trai bạn' },
    'chong|chi gai|toi': { term: 'anh rể', phrase: 'chồng của chị gái bạn' },
    'chong|em gai|toi': { term: 'em rể', phrase: 'chồng của em gái bạn' },
};

// "Vợ của anh trai bố tôi thì gọi là gì?" -> bác gái.
function parseKinshipCallTerm(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    const match = normalized.match(/^(vo|chong) (?:cua )?(anh trai|em trai|chi gai|em gai) (?:cua )?(bo|cha|me|toi|minh)(?: toi| minh)? (?:goi la gi|goi bang gi|xung ho the nao|xung ho ra sao|la gi)$/);
    if (!match) return null;
    const owner = match[3] === 'bo' ? 'cha' : (match[3] === 'minh' ? 'toi' : match[3]);
    const entry = SPOUSE_CALL_TERMS[`${match[1]}|${match[2]}|${owner}`];
    if (!entry) return null;
    return { intent: 'kinship_call_term', confidence: 0.84, entities: { term: entry.term, phrase: entry.phrase } };
}

function parseRelationshipToCurrentUser(message) {
    const text = stripQuestionNoise(message);
    const match = text.match(new RegExp(`^(.+?)\\s+(?:là|la)\\s+(?:gì|gi)\\s+(?:của|cua)\\s+(${SELF_WORD_PATTERN}|con|em|cháu|chau)\\??$`, 'i'));
    if (!match) return null;
    return {
        intent: 'find_relationship',
        confidence: 0.92,
        entities: {
            targetName: makeNameAlternatives(match[1]),
            source: 'current_member',
        },
    };
}

function parseKinshipLookup(message) {
    const text = normalizeAccented(stripQuestionNoise(message));
    const core = text
        .replace(/^(ai là|ai la)\s+/, '')
        .replace(/\s+(là ai|la ai|tên gì|ten gi|tên là gì|ten la gi|gồm những ai|gom nhung ai|gồm ai|gom ai|là những ai|la nhung ai|có những ai|co nhung ai|là người nào|la nguoi nao)$/, '')
        .trim();

    let fragment = null;
    let count = false;
    const countMatch = core.match(new RegExp(`^${SELF_WORD_PATTERN}\\s+(?:có|co)\\s+(?:mấy|may|bao nhiêu|bao nhieu)\\s+(.+?)(?:\\s+(?:không|khong))?$`));
    if (countMatch) {
        fragment = countMatch[1];
        count = true;
    } else {
        const ownerMatch = core.match(new RegExp(`^(.+?)\\s+(?:(?:của|cua)\\s+)?${SELF_WORD_PATTERN}$`));
        if (ownerMatch) fragment = ownerMatch[1];
    }
    if (!fragment) return null;
    fragment = fragment.replace(/^(người|nguoi)\s+/, '');

    // Đúng một từ xưng hô; chuỗi "em của ông nội tôi" để parser biểu thức quan hệ xử lý.
    const { terms, rest, accented } = splitKinshipTerms(fragment);
    if (terms.length !== 1 || rest.length) return null;
    let keys = withRegionalSenses(terms[0].keys); // "mợ" khác nghĩa theo vùng -> ["mợ", "mẹ"] (L12)
    // "ba co" gõ không dấu = "bà cố" (cụ) hoặc "bà cô" (em gái của ông nội): mơ hồ thật, để controller tra dữ liệu rồi hỏi lại.
    if (!accented && terms[0].text === 'ba co' && !keys.includes('cụ')) keys = ['cụ', ...keys];
    return {
        intent: 'find_by_kinship',
        confidence: 0.9,
        entities: {
            kinshipTerm: keys[0],
            ambiguousTerms: keys.length > 1 ? keys : null, ambiguityNote: regionalNote(keys),
            count,
            strict: Boolean(terms[0].strict),
        },
    };
}

// "Ai quan hệ gần nhất với tôi?", "Người thân gần nhất của tôi là ai?"
function parseNearestRelatives(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    if (!/\b(quan he|ho hang|nguoi than)\b/.test(normalized) || !/\b(gan nhat|than nhat|gan gui nhat)\b/.test(normalized)) return null;
    if (!/\b(toi|minh|tui)\b/.test(normalized)) return null;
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
