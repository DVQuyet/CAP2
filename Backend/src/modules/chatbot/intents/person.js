// Parser ý định đọc chữ có dấu (bước L8): một người có trong gia phả không, thông tin một người.
// Tên người cắt theo vị trí trên câu gốc nên giữ nguyên dấu ("Hòa" không thành "hoa").
const { overviewTitle } = require('../titledKinSuggestion');
const { splitKinshipTerms, normalizeAccented } = require('../kinshipTermService');
const { nameBeforeField } = require('./personFields');
const { collapseSelfOf } = require('./selfOf');
const lexicon = require('../text/lexicon');
const { TITLE_WORDS, NOT_A_NAME, stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail, cutHead, removeAll, isSelf } = require('./accentMatch');

const YEAR = '(?:năm|nam)';
const COUNTING = words('\\b(?:có bao nhiêu|bao nhiêu|mấy|số lượng|tổng số|thống kê|đếm)\\b');
const FIND_WORD = words('\\b(?:có|tìm|kiểm tra|tra|tồn tại)\\b');
const OWN_RELATIVE_NAME = words('\\b(?:tôi|mình|tui) tên (?:là )?gì$');
const NOT_ABOUT_PEOPLE = words('\\b(?:kỷ niệm|kỉ niệm|câu chuyện|sự kiện|lịch|sinh nhật|giỗ)\\b');
const TREE_SCOPE = words('\\b(?:gia phả|trong cây|cây|tên)\\b');
const IS_THERE = words('^có .+ không$');
const FIND_FIRST = words('^tìm ');
const EXPLICIT_NAME = words('\\b(?:ai|người|người nào) (?:có )?tên\\b');
const EXISTS_HEADS = ['^trong (?:họ|dòng họ|dòng tộc)(?: mình| ta| này)? có ', '^trong gia phả có ', '^gia phả có ', '^trong cây có ', '^cây có ', '^có ', '^tìm ', '^(?:ai|người nào|người) (?:có )?tên (?:là )?']
    .map((source) => words(source));
// "... Hùng trong họ không": phần phạm vi không thuộc tên (trước đây tra người tên "Hùng Trong Họ").
const EXISTS_TAILS = [' (?:có )?(?:ở )?trong (?:họ|dòng họ|dòng tộc)(?: mình| ta| này| không| nhỉ)*$', ' có trong (?:gia phả|cây).*$', ' trong (?:gia phả|cây).*$', ' không$'].map((source) => words(source));
const NOT_NAME_WORDS = words('\\b(?:có không|không|trong gia phả|gia phả|trong cây|cây|hiện tại|tên)\\b');
// "Ai trong họ tên Linh?", "Những ai tên Hùng?", "Trong họ ai tên Lan": tra người theo tên (trước đây coi là ngoài phạm vi).
const WHO_NAMED = words('^(?:trong (?:họ|dòng họ|gia phả|cây) )?(?:ai|những ai|người nào|những người nào) (?:trong (?:họ|dòng họ|gia phả|cây) )?(?:có )?tên (?:là )?(?<name>.+)$');

// "Có mấy người tên Hùng?": đếm người trùng tên (trước đây trả tổng số thành viên của cả gia phả).
const COUNT_NAMED = words('^(?:trong (?:họ|dòng họ|gia phả|cây) )?(?:có )?(?:bao nhiêu|mấy) người (?:trong (?:họ|dòng họ|gia phả|cây) )?(?:có )?tên (?:là )?(?<name>.+)$');

// "Có ai sinh năm 1963 không?" hỏi theo năm sinh (parseScopedStats), "Ai sinh năm 1963" không phải tên người.
const BORN_IN_YEAR = words('^(?:trong (?:họ|dòng họ|gia phả) )?có (?:những )?ai (?:trong (?:họ|dòng họ|gia phả) )?(?:là người )?sinh (?:vào |trong )?(?:năm|tháng) \\d{1,4}(?: .+)?$');

function parsePersonExists(message) {
    const text = stripQuestionNoise(message);
    if (BORN_IN_YEAR.test(text)) return null;
    const counted = COUNT_NAMED.match(text);
    const named = counted || WHO_NAMED.match(text);
    if (named && !NOT_A_NAME.test(named.groups.name.trim()) && (counted || !COUNTING.test(text))) {
        const name = EXISTS_TAILS.reduce((rest, tail) => cutTail(rest, tail), named.groups.name.trim()).trim();
        return { intent: 'person_exists', confidence: 0.88, entities: { targetName: makeNameAlternatives(name), rawName: name.toLocaleLowerCase('vi-VN') } };
    }
    if (COUNTING.test(text) || !FIND_WORD.test(text)) return null;
    // "... tôi tên gì" là hỏi tên một người thân; câu hỏi về kỷ niệm/sự kiện/lịch không phải tra tên người.
    if (OWN_RELATIVE_NAME.test(text) || NOT_ABOUT_PEOPLE.test(text)) return null;
    if (!TREE_SCOPE.test(text) && !IS_THERE.test(text) && !FIND_FIRST.test(text)) return null;
    // "ai tên X", "người tên X": người dùng nói rõ đó là tên, cho phép tên một chữ ("Lan", "Hùng").
    const explicitName = EXPLICIT_NAME.test(text);

    let name = EXISTS_HEADS.reduce((rest, head) => cutHead(rest, head), text);
    name = EXISTS_TAILS.reduce((rest, tail) => cutTail(rest, tail), name);
    name = removeAll(name, NOT_NAME_WORDS);
    if (!name) return null;
    if (name.split(/\s+/).length < 2 && !explicitName) return null;

    return {
        intent: 'person_exists',
        confidence: 0.9,
        entities: {
            targetName: makeNameAlternatives(name),
            // Chữ thường như bản cũ, nhưng giữ dấu ("hòa" không thành "hoa").
            rawName: name.toLocaleLowerCase('vi-VN'),
        },
    };
}

const FIELDS = [
    ['contact_info', '(?:số điện thoại|điện thoại|sđt|email|liên lạc|zalo)'],
    ['death_info', `(?:mất ${YEAR} nào|mất ${YEAR}|${YEAR} mất|ngày mất|mất ngày|mất khi nào|qua đời|từ trần|mất lúc nào)`],
    ['alive_info', '(?:còn sống không|còn sống|còn không|đã mất chưa|mất chưa|còn tại thế)'],
    ['age_info', '(?:bao nhiêu tuổi|mấy tuổi|tuổi|thọ bao nhiêu|thọ mấy)'],
    ['birth_info', `(?:sinh ${YEAR} nào|sinh ${YEAR}|${YEAR} sinh|ngày sinh|sinh ngày|sinh khi nào|sinh lúc nào|sinh nhật|sinh tháng (?:mấy|nào))`],
    ['hometown_info', '(?:quê quán|quê ở đâu|quê)'],
    ['address_info', '(?:địa chỉ|sống ở đâu|ở đâu)'],
    ['bio_info', '(?:tiểu sử|cuộc đời|là người thế nào|làm nghề gì)'],
].map(([field, source]) => [field, words(`\\b${source}\\b`)]);
// Từ hỏi trường thông tin, để cắt khỏi câu khi tách tên.
// Cụm hỏi tuổi có chữ đi trước ("mất lúc mấy tuổi", "năm nay mấy tuổi") đứng đầu để cắt trọn khỏi tên người.
const AGE_PHRASES = '(?:mất|qua đời|sống) (?:khi |lúc )?(?:được )?(?:bao nhiêu|mấy) tuổi|(?:được )?hưởng thọ (?:bao nhiêu|mấy)(?: tuổi)?'
    + `|${YEAR} nay (?:được )?(?:bao nhiêu|mấy) tuổi|sinh tháng (?:mấy|nào)|sinh nhật`;
const FIELD_WORDS = `(?:${AGE_PHRASES}|thọ bao nhiêu tuổi|thọ mấy tuổi|thọ bao nhiêu|số điện thoại|điện thoại|sđt|email|liên lạc|zalo`
    + `|sinh ${YEAR} nào|sinh ${YEAR}|${YEAR} sinh|ngày sinh|sinh ngày|mất ${YEAR} nào|mất ${YEAR}|${YEAR} mất|ngày mất`
    + '|mất khi nào|qua đời|còn sống không|còn sống|đã mất chưa|bao nhiêu tuổi|mấy tuổi|quê quán|quê ở đâu|quê|địa chỉ'
    + '|sống ở đâu|tiểu sử|cuộc đời|ghi chú|thông tin)';
const NOTE_WORDS = words('\\b(?:thông tin|ghi chú)\\b');
const OVERVIEW = [words(' (?:là ai|tên (?:đầy đủ )?(?:là )?gì)$'), words('^(?:giới thiệu|cho tôi biết về) ')]; // "Cô Hạnh tên gì"
const TARGET_CUTS = [
    [cutHead, words('^(?:cho tôi biết|xem|hỏi|giới thiệu) (?:về )?')],
    [cutHead, words(`^${FIELD_WORDS}(?: (?:của|về))?(?: |$)`)],
    [cutTail, words(` ${FIELD_WORDS}\\b.*$`)],
    [cutTail, words(' (?:là ai|là gì|ở đâu|là năm nào|là ngày nào|năm nào|khi nào|không|tên (?:đầy đủ )?(?:là )?gì)$')],
    [cutHead, words('^(?:của|về) ')],
];
const CLAN_TARGET = words('\\b(?:nhà thờ|từ đường|dòng họ|gia phả|họ tộc|trưởng họ|trưởng chi|thủy tổ|tổ tiên)\\b');
const OF_WORD = words('\\bcủa\\b');
const PRONOUN = words('^(?:bạn|em|anh|chị|ông ấy|bà ấy|người đó|người này|họ|ai)$');
const SELF_WORDS = words('^{self}$');

function personTarget(text) {
    const target = TARGET_CUTS.reduce((rest, [cut, part]) => cut(rest, part), nameBeforeField(text) || text).trim();
    return isSelf(target) ? '' : target;
}

// "X là ai" chỉ hỏi tổng quan khi X là tên người (không phải đại từ hay từ xưng hô).
function overviewTargetOk(target) {
    if (!target || PRONOUN.test(target)) return false;
    const { terms, rest } = splitKinshipTerms(target);
    if (terms.length && !rest.length) return false;
    const word = normalizeAccented(target);
    const maybeName = word.length > 1 && !lexicon.isKnownWord(word) && !lexicon.isKeepWord(word) && !NOT_A_NAME.test(word);
    return target.split(/\s+/).length >= 2 || TITLE_WORDS.test(`${target} `) || maybeName;
}

function parsePersonInfo(message) {
    const text = stripQuestionNoise(message);
    const field = (FIELDS.find(([, pattern]) => pattern.test(text)) || [null])[0];
    const asksOverview = OVERVIEW.some((pattern) => pattern.test(text)) || (!field && Boolean(overviewTitle(text)));
    if (!field && !NOTE_WORDS.test(text) && !asksOverview) return null;

    const target = collapseSelfOf(personTarget(text));
    if (CLAN_TARGET.test(target) || OF_WORD.test(target)) return null;
    if (target && !field) {
        const { terms, rest } = splitKinshipTerms(target);
        if (terms.length && rest.every((word) => SELF_WORDS.test(word))) return null;
    }
    if (asksOverview && !field && !overviewTargetOk(target)) return null;

    return {
        intent: 'person_info',
        confidence: target ? 0.82 : 0.72,
        subtype: field || (asksOverview ? 'overview' : null),
        entities: target ? makeNameAlternatives(target) : [],
    };
}

module.exports = {
    PERSON_FIELDS: FIELDS,
    personTarget,
    parsePersonExists,
    parsePersonInfo,
};
