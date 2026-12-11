// So tuổi hai người ("Ai lớn tuổi hơn, bố tôi hay chú Nam?", "Tôi hơn Khôi mấy tuổi?") và hỏi thứ bậc anh em
// ("Chú Nam là anh hay em của bố tôi?", trả lời bằng quan hệ trong gia phả, không theo tuổi). Đọc chữ có dấu.
// "A và B ai lớn hơn" (không có "tuổi") vẫn là so vai vế, do parseCompareRelationship lo.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

// "gia": bước chuẩn hóa chính tả đổi "già" thành "gia" trước khi tới parser.
const OLDER = '(?:lớn tuổi|nhiều tuổi|lớn|già|gia|cao tuổi)';
const YOUNGER = '(?:nhỏ tuổi|ít tuổi|trẻ)';
const ANY = `(?:${OLDER}|${YOUNGER})`;
const WHO_FIRST = words(`^ai ${ANY} hơn,? (?:giữa )?(?<a>.+?) (?:hay|và) (?<b>.+?)$`);
const WHO_LAST = words(`^(?:giữa )?(?<a>.+?) (?:và|với|hay) (?<b>.+?)(?: thì)? ai (?:lớn tuổi|nhiều tuổi|già|gia|cao tuổi|nhỏ tuổi|ít tuổi|trẻ) hơn$`);
// Bước chuẩn hóa gộp "bố và mẹ" thành "bố mẹ".
const PARENTS = words(`^ai ${ANY} hơn,? (?:giữa )?(?<a>bố|cha|ba) (?<b>mẹ|má)(?: tôi| mình)?$`);
const PARENTS_FIRST = words(`^(?<a>bố|cha|ba) (?<b>mẹ|má)(?: tôi| mình)?(?: thì)? ai (?:lớn tuổi|nhiều tuổi|già|gia|nhỏ tuổi|ít tuổi|trẻ) hơn$`);
const GAP = words('^(?<a>.+?) (?:hơn|kém|thua) (?<b>.+?) (?:mấy|bao nhiêu) tuổi$');
const YES_NO = words('^(?<a>.+?) (?:có )?(?:lớn tuổi|nhiều tuổi|lớn|già|gia|nhỏ tuổi|ít tuổi|trẻ|nhỏ) hơn (?<b>.+?) (?:không|phải không|đúng không)$');
const ELDER_OR_YOUNGER = words('^(?<a>.+?) là (?:anh|chị) hay (?:là )?em(?: của| với)? (?<b>.+?)$');
// "ai" đứng ở một vế là câu hỏi tìm người, không phải so hai người.
const WHO = words('\\bai\\b');

function sides(found) {
    const a = found.groups.a.trim();
    const b = found.groups.b.trim();
    if (!a || !b || WHO.test(a) || WHO.test(b) || (isSelf(a) && isSelf(b))) return null;
    const side = (value) => (isSelf(value) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(value) });
    return [side(a), side(b)];
}

function parseSiblingOrder(text) {
    const found = ELDER_OR_YOUNGER.match(text);
    const pair = found && sides(found);
    if (!pair) return null;
    const [left, right] = pair;
    if (right.self) return { intent: 'find_relationship', confidence: 0.86, entities: { targetName: left.names, source: 'current_member' } };
    // Trả lời theo góc nhìn người đứng sau: "X là em trai của Y".
    return {
        intent: 'compare_relationship',
        confidence: 0.86,
        entities: { personAName: right.names, personBName: left.names, personASelf: right.self, personBSelf: left.self },
    };
}

function parseAgeCompare(message) {
    const text = stripQuestionNoise(message);
    const sibling = parseSiblingOrder(text);
    if (sibling) return sibling;
    const found = PARENTS.match(text) || PARENTS_FIRST.match(text) || WHO_FIRST.match(text) || WHO_LAST.match(text) || GAP.match(text) || YES_NO.match(text);
    const pair = found && sides(found);
    if (!pair) return null;
    return { intent: 'age_compare', confidence: 0.86, graphOnly: true, entities: { people: pair } };
}

module.exports = { parseAgeCompare };
