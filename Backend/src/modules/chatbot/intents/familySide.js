// "Bên ngoại tôi có những ai?", "Bên nội tôi gồm những ai?", "họ nội của tôi", "ben ngoai toi co nhung ai",
// "Đằng nội tui có mấy người?" (L15): liệt kê họ hàng theo nhánh cha (nội) hoặc mẹ (ngoại) của người hỏi.
// Đọc chữ có dấu (accentMatch), không bỏ dấu.
// Câu nói về chính người hỏi (có "tôi/mình" hoặc không nêu ai), hoặc "bên ngoại của Trần Văn A" (vế sau phải là tên người).
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');
const { splitKinshipTerms } = require('../kinshipTermService');

const SIDE = '(?<side>nội|ngoại)';
const OWNER = '(?:(?: của)?(?: nhà| gia đình)? {self}| của (?<owner>.+?))?';
const PREFIX = '(?:bên|họ|(?:họ|họ hàng|bà con|bên) nhà|phía|đằng|nhà|họ hàng bên|bà con bên|người bên|những người bên)';
const LIST_TAIL = '(?:có những ai|gồm những ai|gồm có những ai|có ai|gồm ai|là những ai|có những người nào|gồm những người nào|những ai)';
const COUNT_TAIL = '(?:có bao nhiêu người|có mấy người|gồm bao nhiêu người|gồm mấy người|bao nhiêu người|mấy người)';

const ASK_LIST = words(`^${PREFIX} ${SIDE}${OWNER} (?:thì )?${LIST_TAIL}$`);
const ASK_COUNT = words(`^${PREFIX} ${SIDE}${OWNER} (?:thì )?${COUNT_TAIL}$`);
// "Họ nội của tôi", "bên ngoại tôi": chỉ nêu nhánh, cần có từ tự xưng để không nhận nhầm tên riêng.
const BARE = words(`^(?:bên|họ|phía|đằng|họ hàng bên|bà con bên) ${SIDE}(?: của)? {self}$`);
// "Ai là họ hàng bên nội của tôi", "Những ai thuộc bên ngoại tôi", "Liệt kê họ hàng bên nội của tôi".
const WHO_FIRST = words(`^(?:ai|những ai|những người nào|liệt kê|kể tên|cho tôi xem|cho tôi biết) (?:là |thuộc |ở |những người |người |họ hàng |bà con )?${PREFIX} ${SIDE}${OWNER}$`);
const PATERNAL = words('^nội$');

const SELF_TOKENS = new Set(['tôi', 'mình', 'tui', 'tớ', 'toi', 'minh']);

// Vế "của …": họ tên, hoặc cách gọi của người hỏi ("bố tôi", "mẹ mình": mỗi từ một nghĩa, giữ nguyên để tra theo đồ thị).
// Trả undefined khi không nhận (cách gọi nhiều nghĩa như "ba toi" để parser khác hỏi lại).
function ownerNames(owner) {
    const text = String(owner || '').trim();
    if (!text || isSelf(text)) return null;
    const { terms, rest } = splitKinshipTerms(text);
    if (!terms.length) return makeNameAlternatives(text);
    const ownKin = terms.every((term) => term.keys.length === 1) && rest.length > 0 && rest.every((word) => SELF_TOKENS.has(word));
    return ownKin ? [text] : undefined;
}

function parseFamilySide(message) {
    const text = stripQuestionNoise(message);
    const count = ASK_COUNT.match(text);
    const found = count || ASK_LIST.match(text) || BARE.match(text) || WHO_FIRST.match(text);
    if (!found) return null;
    const owner = found.groups.owner ? ownerNames(found.groups.owner) : null;
    if (owner === undefined) return null;
    return {
        intent: 'family_side',
        confidence: 0.84,
        graphOnly: true,
        entities: { side: PATERNAL.test(found.groups.side) ? 'paternal' : 'maternal', countOnly: Boolean(count), ...(owner ? { personName: owner } : {}) },
    };
}

module.exports = { parseFamilySide };
