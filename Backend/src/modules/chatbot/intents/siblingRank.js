// Thứ bậc trong anh chị em: "Em út của bố tôi là ai?", "Anh em tôi ai lớn nhất?", "Trong anh em của X ai trẻ nhất?".
// Trước đây unknown hoặc trả người lớn/nhỏ tuổi nhất cả dòng họ. Handler: siblingRankHandler.js.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail, isSelf } = require('./accentMatch');

const ASK_END = words(' (?:là ai|là người nào|tên gì|tên là gì)$');
const RANK = '(?<rank>lớn tuổi nhất|nhiều tuổi nhất|lớn nhất|cả|trưởng|nhỏ tuổi nhất|ít tuổi nhất|trẻ nhất|nhỏ nhất|bé nhất|út)';
const SIBLINGS = '(?:anh chị em|anh em|chị em)(?: ruột)?(?: (?:của|nhà|trong nhà))?';
const PATTERNS = [
    words(`^(?:ai là )?em (?<rank>út)(?: của| nhà)? (?<name>.+?)$`),
    words(`^(?:trong )?(?:các )?${SIBLINGS} (?<name>.+?),?(?: thì)? ai (?:là )?(?:người )?${RANK}$`),
    words(`^ai (?:là )?(?:người )?${RANK} trong (?:số )?(?:các )?${SIBLINGS} (?<name>.+?)$`),
];
// "Anh em trai của bố tôi gồm những ai?", "Tôi có mấy chị em gái?" (trước đây unknown).
const BY_SEX = '(?<kind>anh em trai|chị em gái)(?: ruột)?';
const SEX_PATTERNS = [
    words(`^${BY_SEX} của (?<name>.+?)(?: (?:gồm|là)(?: có)?(?: những)? ai)?$`),
    words(`^(?<name>.+?) có (?:mấy|bao nhiêu) (?:người )?${BY_SEX}$`),
];
const BROTHERS = words('^anh em trai$');
const LAST = words('^(?:út|nhỏ tuổi nhất|ít tuổi nhất|trẻ nhất|nhỏ nhất|bé nhất)$');
const YOUNGEST_SIBLING = words('\\bem út\\b');

const targetOf = (name) => (isSelf(name) ? ['tôi'] : makeNameAlternatives(name));

function parseSiblingRank(message) {
    const text = cutTail(stripQuestionNoise(message), ASK_END);
    const bySex = SEX_PATTERNS.map((pattern) => pattern.match(text)).find(Boolean);
    if (bySex) {
        const gender = BROTHERS.test(bySex.groups.kind) ? 1 : 2;
        return { intent: 'sibling_rank', confidence: 0.86, graphOnly: true, entities: { targetName: targetOf(bySex.groups.name.trim()), gender } };
    }
    const found = PATTERNS.map((pattern) => pattern.match(text)).find(Boolean);
    const name = found ? found.groups.name.trim() : '';
    if (!name) return null;
    const order = LAST.test(found.groups.rank) ? 'last' : 'first';
    return { intent: 'sibling_rank', confidence: 0.86, graphOnly: true, entities: { targetName: targetOf(name), order, youngerOnly: YOUNGEST_SIBLING.test(text) } };
}

module.exports = { parseSiblingRank };
