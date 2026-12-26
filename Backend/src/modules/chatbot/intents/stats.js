// Parser ý định đọc chữ có dấu (bước L8): đếm con cháu, xếp hạng tuổi và đời, thống kê, cùng đời, tổ tiên, đời thứ mấy.
// "năm" (năm sinh) và "nam" (giới tính), "chi" (chi họ) và "chị" khác nhau khi câu có dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail, cutHead, isSelf } = require('./accentMatch');

const DESCENDANTS = words('^(?:chi|nhánh|con cháu|hậu duệ|dòng dõi) (?<of>của )?(?<name>.+?) có (?:bao nhiêu|mấy) người(?: .*)?$');
// Không có "của" thì phải là "nhánh ông Bình"; "chi trưởng có mấy người" không phải tên người.
const TITLED = words('^(?:cụ|ông|bà|bác|chú) ');
const BIRTH_NOTE = words(' (?:sinh|sanh|mất) (?:năm|nam) \\d{3,4}$');
// "Cụ Thành có bao nhiêu con cháu?", "Ông Bình có mấy người hậu duệ" (trước đây unknown).
const HAS_DESCENDANTS = words('^(?<name>.+?) có (?:bao nhiêu|mấy) (?:người )?(?:con cháu|hậu duệ)(?: tất cả| cả thảy| cả trai lẫn gái)?$');

// Bước sửa dấu đổi "Chi của ông Hòa" thành "Chị của ...": một người chị không "có bao nhiêu người" nên hiểu là chi.
const CHI_AS_CHI = words('^chị của (?<name>(?:cụ|ông|bà) .+?) có (?:bao nhiêu|mấy) người$');
// "Con cháu đời thứ 6 của cụ Thành có ai?", "Con cháu ông Bình ở đời thứ 5 là những ai?"
const IN_GENERATION = '(?:đời|thế hệ)(?: thứ)? (?<generation>\\d{1,2})';
const WHO_TAIL = '(?: (?:có|gồm|là)?(?: ?những| ?bao nhiêu| ?mấy)? ?(?:ai|người|người nào))?';
const DESCENDANTS_IN = [
    words(`^(?:con cháu|hậu duệ|cháu chắt)(?: ở| thuộc)? ${IN_GENERATION}(?: của)? (?<name>.+?)${WHO_TAIL}$`),
    words(`^(?:con cháu|hậu duệ|cháu chắt)(?: của)? (?<name>.+?)(?: ở| thuộc) ${IN_GENERATION}${WHO_TAIL}$`),
];

// "Nhánh của ông Bình có bao nhiêu người?", "Con cháu của X có bao nhiêu người cả trai lẫn gái?"
function parseDescendantCount(message) {
    const text = stripQuestionNoise(message);
    const inGeneration = DESCENDANTS_IN.map((form) => form.match(text)).find(Boolean);
    if (inGeneration) {
        const { name: who, generation } = inGeneration.groups;
        return { intent: 'descendant_count', confidence: 0.84, entities: { targetName: isSelf(who) ? ['tôi'] : makeNameAlternatives(who), generation: Number(generation) } };
    }
    const listed = DESCENDANTS.match(text);
    const found = (listed && (listed.groups.of || TITLED.test(listed.groups.name)) ? listed : null) || HAS_DESCENDANTS.match(text) || CHI_AS_CHI.match(text);
    if (!found) return null;
    // Bỏ phần mô tả thêm sau tên: "ông bình sinh năm 1940".
    const name = cutTail(found.groups.name, BIRTH_NOTE).trim();
    if (!name || isSelf(name)) return null;
    return { intent: 'descendant_count', confidence: 0.82, entities: { targetName: makeNameAlternatives(name) } };
}

const OLDEST = words('\\b(?:lớn tuổi nhất|cao tuổi nhất|già nhất|nhiều tuổi nhất|cao niên nhất)\\b');
const YOUNGEST = words('\\b(?:nhỏ tuổi nhất|trẻ nhất|ít tuổi nhất|bé nhất)\\b');

function parseAgeRanking(message) {
    const text = stripQuestionNoise(message);
    const oldest = OLDEST.test(text);
    if (!oldest && !YOUNGEST.test(text)) return null;
    return {
        intent: 'stats_count',
        confidence: 0.86,
        entities: { metric: oldest ? 'oldest_living' : 'youngest_living', generation: null },
    };
}

const LARGEST_GENERATION = words('\\b(?:đời|thế hệ) nào (?:có )?(?:đông|nhiều)(?: người)?(?: nhất)?\\b|\\b(?:đời|thế hệ) (?:đông|nhiều người) nhất\\b');

// "Đời nào đông người nhất?"
function parseGenerationRanking(message) {
    if (!LARGEST_GENERATION.test(stripQuestionNoise(message))) return null;
    return { intent: 'stats_count', confidence: 0.86, entities: { metric: 'largest_generation', generation: null } };
}

const BELONGS_TO_GENERATION = words('\\bthuộc (?:đời|thế hệ)\\b');
const HOW_MANY_WORD = words('\\bmấy\\b');
const WHICH_GENERATION = words('\\b(?:đời thứ mấy|thế hệ thứ mấy|là (?:đời|thế hệ) mấy)\\b');
// "sinh nam 1990" trong câu có dấu vẫn là năm sinh: "sinh nam" (sinh con trai) không phải câu hỏi thống kê.
const YEAR_OF = words('\\b(?:sinh|mất|qua đời) (?:năm|nam)\\b|\\b(?:năm|nam) (?:sinh|mất)\\b');
const SELF_HAS = words('^(?:tôi|mình|tui) có (?:mấy|bao nhiêu) ');
const ASKS_COUNT = words('\\b(?:có bao nhiêu|bao nhiêu|mấy|số lượng|tổng số|thống kê|đếm)\\b');
const FAMILY_SCOPE = words('\\b(?:gia phả|dòng họ|họ tộc|thành viên|người|đời|thế hệ|chi|nhánh|nam|nữ|còn sống|đã mất|qua đời)\\b');
const GENERATION_NUMBER = words('\\b(?:đời|thế hệ)\\s*(?:thứ\\s*)?(?<generation>\\d{1,3})\\b');
// "Trần Văn Nam bao nhiêu tuổi", "Chú Nam năm nay mấy tuổi": hỏi tuổi một người; "Nam" là tên, không phải giới tính.
const AGE_ASK = words('\\b(?:bao nhiêu|mấy) tuổi\\b|\\bthọ (?:bao nhiêu|mấy)\\b');
const METRICS = [
    ['deceased_count', words('\\b(?:đã mất|qua đời|đã khuất|từ trần)\\b')],
    ['living_count', words('\\b(?:còn sống|đang sống|còn tại thế|còn (?:bao nhiêu|mấy) người sống)\\b')],
    ['gender_count', words('\\b(?:nam và nữ|nam nữ|bao nhiêu nam|bao nhiêu nữ|mấy nam|mấy nữ|giới tính)\\b')],
    ['branch_count', words('\\b(?:chi|nhánh)\\b')],
];
const GENERATION_WORD = words('\\b(?:đời|thế hệ)\\b');

function statsMetric(text, generation) {
    const hit = METRICS.find(([, metricWords]) => metricWords.test(text));
    if (hit) return hit[0];
    return GENERATION_WORD.test(text) && !generation ? 'generation_count' : 'member_count';
}

// Câu về đời của một người, không phải đếm cả gia phả (trước đây trả "Gia phả hiện có N đời").
const FROM_FOUNDER = words('^(?<name>.+?) cách (?:cụ tổ|thủy tổ|ông tổ|đời đầu) (?:bao nhiêu|mấy) (?:đời|thế hệ)$');
const OWN_GENERATION_SIZE = words('^(?:đời|thế hệ) (?:của )?(?<name>.+?) có (?:bao nhiêu|mấy) người$');
const GENERATION_LABEL = words('^(?:thứ )?(?:\\d+|nào)$');

function personGenerationQuestion(text) {
    const far = FROM_FOUNDER.match(text);
    if (far) {
        const name = far.groups.name.trim();
        const self = isSelf(name);
        return { intent: 'find_generation', confidence: 0.84, entities: { targetName: self ? [] : makeNameAlternatives(name), source: self ? 'current_member' : 'named_person' } };
    }
    const size = OWN_GENERATION_SIZE.match(text);
    const name = size && size.groups.name.trim();
    if (!name || GENERATION_LABEL.test(name) || CLAN_SUBJECT.test(name)) return null;
    const self = isSelf(name);
    return { intent: 'same_generation', confidence: 0.84, entities: { targetName: self ? [] : makeNameAlternatives(name), source: self ? 'current_member' : 'named_person' } };
}

// "Đời của tôi có mấy người còn sống?": đời của người hỏi, đếm theo còn sống / đã mất.
const OWN_GENERATION_COUNT = words('^(?:đời|thế hệ)(?: của)? {self} (?:có |còn )+');

function parseStatsCount(message) {
    const text = stripQuestionNoise(message);
    const aboutPerson = personGenerationQuestion(text);
    if (aboutPerson) return aboutPerson;
    if (SAME_GENERATION.test(text)) return null; // "cùng đời với X có mấy người": parseSameGeneration
    if (BELONGS_TO_GENERATION.test(text) && HOW_MANY_WORD.test(text)) return null;
    // "Tôi đời thứ mấy" hỏi đời của một người; "Tôi có mấy anh chị em/con" là tra xưng hô.
    if (WHICH_GENERATION.test(text)) return null;
    // "X sinh năm bao nhiêu": hỏi năm sinh/mất của một người.
    if (YEAR_OF.test(text) || SELF_HAS.test(text) || AGE_ASK.test(text)) return null;
    if (!ASKS_COUNT.test(text) || !FAMILY_SCOPE.test(text)) return null;

    const generationMatch = GENERATION_NUMBER.match(text);
    const generation = generationMatch ? Number(generationMatch.groups.generation) : null;
    return {
        intent: 'stats_count',
        confidence: generation ? 0.92 : 0.88,
        entities: {
            metric: statsMetric(text, generation),
            ...(OWN_GENERATION_COUNT.test(text) && { ownGeneration: true }),
            generation: Number.isFinite(generation) && generation > 0 ? generation : null,
        },
    };
}

const AFTER_PREPOSITION = words('\\b(?:với|của) (?<rest>.+)$');
const ASK_TAIL = words(' (?:có (?:bao nhiêu|mấy) người|là ai|là những ai|gồm những ai|gồm ai|là gì|tên gì)$');
const CLAN_SUBJECT = words('^(?:dòng họ|họ|gia phả|họ tộc|dòng tộc|cả họ|dòng họ mình|họ mình|dòng họ này|họ này|gia phả này|dòng họ tôi|họ tôi)$');
const SELF_SUBJECT = words('^(?:tôi|mình|em|con|cháu|tui)$');

// Tên người sau "với/của"; "tôi/mình" hoặc không có tên nghĩa là chính người đang hỏi.
function extractSubjectAfterPreposition(text) {
    const found = AFTER_PREPOSITION.match(text);
    const raw = found ? cutTail(stripQuestionNoise(found.groups.rest), ASK_TAIL).trim() : '';
    if (raw && CLAN_SUBJECT.test(raw)) return { source: 'clan', targetName: [] };
    if (!raw || SELF_SUBJECT.test(raw)) return { source: 'current_member', targetName: [] };
    return { source: 'named_person', targetName: makeNameAlternatives(raw) };
}

const SAME_GENERATION = words('\\b(?:cùng đời|cùng thế hệ|ngang đời|ngang thế hệ)\\b');

function parseSameGeneration(message) {
    const text = stripQuestionNoise(message);
    if (!SAME_GENERATION.test(text)) return null;
    return {
        intent: 'same_generation',
        confidence: 0.84,
        entities: extractSubjectAfterPreposition(text),
    };
}

const ANCESTOR_WORDS = words('\\b(?:tổ tiên|thủy tổ|tiên nhân|ông tổ|cụ tổ)\\b');
const DEATH_DAY = words('\\b(?:giỗ|ngày giỗ|kỵ nhật|kị nhật)\\b');
const FOUNDER = words('\\b(?:thủy tổ|ông tổ|cụ tổ)\\b');

function parseAncestors(message) {
    const text = stripQuestionNoise(message);
    if (!ANCESTOR_WORDS.test(text) || DEATH_DAY.test(text)) return null;
    const subject = extractSubjectAfterPreposition(text);
    // "Thủy tổ dòng họ là ai", "Cụ tổ là ai": hỏi người lập dòng họ, không phải tổ tiên riêng của người hỏi.
    if (FOUNDER.test(text) && subject.source !== 'named_person') {
        return { intent: 'list_ancestors', confidence: 0.86, entities: { source: 'clan', targetName: [] } };
    }
    return {
        intent: 'list_ancestors',
        confidence: 0.84,
        entities: subject,
    };
}

const GENERATION_QUESTION = words('\\bđời thứ|\\bthế hệ|\\blà đời mấy\\b|generation');
// Chỉ khi "tôi" đứng ngay đầu cụm; "ông nội tôi thuộc đời thứ mấy" vẫn là hỏi về ông nội.
const OWN_GENERATION = words('^(?:(?:tôi|tui) (?:thuộc |ở )?(?:đời|thế hệ)\\b|(?:đời|thế hệ) (?:của )?(?:tôi|tui|mình)\\b)');
// "Đời (của) chú Nam là đời thứ mấy": bỏ chữ "đời của" ở đầu và "là" ở cuối trước khi lấy tên.
const GENERATION_HEAD = words('^(?:đời|thế hệ) (?:của )?(?=.+ là (?:đời|thế hệ))');
const TRAILING_IS = words(' là$');
const GENERATION_TAIL = words('\\s*(?:thuộc)?\\s*(?:đời|thế hệ)\\s*(?:thứ)?\\s*mấy.*$');
const THIS_PERSON = words('^người này$');

function parseGeneration(message) {
    const text = stripQuestionNoise(message);
    if (!GENERATION_QUESTION.test(text)) return null;

    // Hỏi về chính người hỏi: "tôi thuộc thế hệ nào", "thế hệ của tôi là đời nào", "đời của tôi là đời thứ mấy".
    if (OWN_GENERATION.test(text)) {
        return { intent: 'find_generation', confidence: 0.84, entities: { targetName: [], source: 'current_member' } };
    }

    let target = cutTail(cutTail(cutHead(text, GENERATION_HEAD), GENERATION_TAIL).trim(), TRAILING_IS).trim();
    if (THIS_PERSON.test(target) || isSelf(target)) target = '';
    return {
        intent: 'find_generation',
        confidence: 0.84,
        entities: {
            targetName: target ? makeNameAlternatives(target) : [],
            source: target ? 'named_person' : 'current_member',
        },
    };
}

module.exports = {
    parseDescendantCount,
    parseAgeRanking,
    parseGenerationRanking,
    parseStatsCount,
    parseSameGeneration,
    parseAncestors,
    parseGeneration,
};
