// Parser ý định đọc chữ có dấu (bước L8): con ruột/nuôi, con, vợ chồng, cha mẹ của một người.
// Tên người cắt theo vị trí trên câu gốc nên giữ nguyên dấu. "còn" khác "con", "bà" khác "ba" khi câu có dấu.
const { sentenceMode } = require('../text/vietnameseText');
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail, cutHead, isSelf } = require('./accentMatch');

// Đuôi hỏi cắt riêng trước khi khớp: tên người đứng cuối mẫu nên đuôi gõ thiếu dấu ("la ai") không bị nuốt vào tên.
const ASK_END = words(' (?:là ai|là gì|tên (?:là )?gì|là những ai|gồm những ai|gồm ai)$');
const withoutAsk = (text) => cutTail(text, ASK_END);
// "Tên vợ chú Nam", "Cho biết tên mẹ của X": bỏ phần "tên" đứng đầu để đọc như câu hỏi người.
const NAME_HEAD = words('^(?:cho (?:tôi |mình )?biết )?tên (?:của )?(?=(?:vợ|chồng|bố|cha|mẹ)\\s)');

const ADOPTION_CHOICE = words('^(?<name>.+?) (?:là )?con (?:ruột|nuôi|riêng) (?:hay|hoặc) (?:là )?con (?:ruột|nuôi|riêng)$');
const ADOPTION_CHECK = words('^(?<name>.+?) có phải (?:là )?con (?:ruột|nuôi|riêng)(?: của .+?)?(?: không)?$');

// "Đinh Văn Phúc là con ruột hay con nuôi?", "X có phải con nuôi không?"
function parseChildStatus(message) {
    const text = stripQuestionNoise(message);
    const found = ADOPTION_CHOICE.match(text) || ADOPTION_CHECK.match(text);
    const nameText = found ? found.groups.name.trim() : '';
    if (!nameText || isSelf(nameText)) return null;
    return { intent: 'child_status', confidence: 0.86, entities: { targetName: makeNameAlternatives(nameText) } };
}

const ORDER_NUMBERS = [
    [2, words('^hai$')], [3, words('^ba$')], [4, words('^(?:tư|bốn)$')], [5, words('^năm$')], [6, words('^sáu$')],
    [7, words('^bảy$')], [8, words('^tám$')], [9, words('^chín$')], [10, words('^mười$')],
];
const CHILD_FILTERS = [
    [words('^nuôi$'), { childFilter: 'adopted' }],
    [words('^riêng$'), { childFilter: 'step' }],
    [words('^ruột$'), { childFilter: 'biological' }],
    [words('^trai$'), { childFilter: 'son' }],
    [words('^gái$'), { childFilter: 'daughter' }],
    [words('^(?:trưởng|cả|đầu lòng|đầu|lớn nhất|lớn)$'), { order: 'first' }],
    [words('^(?:út|nhỏ nhất|bé nhất)$'), { order: 'last' }],
];
const NTH = words('^thứ (?<nth>\\S+)$');

function childFilterOf(word) {
    const hit = CHILD_FILTERS.find(([kind]) => kind.test(word));
    if (hit) return hit[1];
    const nth = NTH.match(word);
    if (!nth) return null;
    const value = nth.groups.nth;
    const named = ORDER_NUMBERS.find(([, number]) => number.test(value));
    return { order: Number(value) || (named ? named[0] : null) };
}

const HAS_CHILD_WORD = words('\\bcon\\b');
// "con trai trưởng", "con gái út": giới tính đi kèm thứ bậc (trước đây unknown).
const TYPED_CHILD = words(`^(?:ai là )?con (?:(?<sex>trai|gái) )?(?<kind>nuôi|riêng|ruột|{eldest}|út|nhỏ nhất|bé nhất|thứ \\S+) (?:của|nhà) (?<name>.+?)$`);
const BARE_CHILD = words('^con (?<kind>trai|gái) (?:của )?(?<name>{title} .+?) {ask:who}$');
// "Trưởng nam / trưởng nữ / út nữ của X" (không có chữ "con").
const TITLED_CHILD = words('^(?:ai là )?(?<kind>trưởng|út) (?<sex>nam|nữ) của (?<name>.+?)$');
const TITLED_SEX = words('^nam$');
const COUNT_CHILDREN = words('^(?<name>.+?) có (?:mấy|bao nhiêu) (?:(?:người|đứa|mụn) )?con(?: (?<kind>nuôi|riêng|ruột|trai|gái))?(?: không)?$');
// "Con trai của bố tôi có mấy người?" (trước đây đếm cả dòng họ).
const COUNT_OF_PARENT = words('^con(?: (?<kind>nuôi|riêng|ruột|trai|gái))? của (?<name>.+?) có (?:mấy|bao nhiêu) (?:người|đứa)$');
// "Con riêng của vợ tôi": con của vợ/chồng với người khác, không phải con riêng của chính người được hỏi.
const SPOUSE_STEP = words('^(?:ai là )?con riêng (?:của )?(?:vợ|chồng)(?: của)? (?<name>.+?)$');
const CHILDREN_OF = [
    words('^con của (?<name>.+?) (?:là ai|gồm ai|là những ai|tên (?:là )?gì)$'),
    words('^tên (?:của )?con của (?<name>.+?)(?: là gì)?$'),
    words('^ai là con của (?<name>.+)$'),
    words('^(?<name>.+?) có (?:mấy )?(?:người )?con\\b'),
];

// "Con của chú Nam ai lớn nhất?", "Con của ông Hưng ai là con cả?"
const CHILD_RANK_ASK = words('^(?:các )?con (?:của )?(?<name>.+?),?(?: thì)? ai (?:là )?(?:con )?(?<rank>cả|trưởng|út|lớn nhất|lớn tuổi nhất|nhỏ nhất|nhỏ tuổi nhất|bé nhất)$');
const LAST_CHILD = words('^(?:út|nhỏ nhất|nhỏ tuổi nhất|bé nhất)$');
const OWN_LIST_FILTERS = new Set(['adopted', 'step']);

function parseChildren(message) {
    const text = stripQuestionNoise(message);
    const titled = TITLED_CHILD.match(withoutAsk(text));
    if (titled && !isSelf(titled.groups.name)) {
        const childFilter = TITLED_SEX.test(titled.groups.sex) ? 'son' : 'daughter';
        return { intent: 'list_children', confidence: 0.88, entities: { targetName: makeNameAlternatives(titled.groups.name), childFilter, ...childFilterOf(titled.groups.kind) } };
    }
    if (!HAS_CHILD_WORD.test(text) || DESCENDANT_WORDS.test(text)) return null; // "con cháu" để parser đếm con cháu lo

    const step = SPOUSE_STEP.match(withoutAsk(text));
    if (step) {
        const targetName = isSelf(step.groups.name) ? ['tôi'] : makeNameAlternatives(step.groups.name);
        return { intent: 'list_children', confidence: 0.88, entities: { targetName, childFilter: 'spouse_step' } };
    }
    const ranked = CHILD_RANK_ASK.match(text);
    if (ranked && !isSelf(ranked.groups.name)) {
        const order = LAST_CHILD.test(ranked.groups.rank) ? 'last' : 'first';
        return { intent: 'list_children', confidence: 0.86, entities: { targetName: makeNameAlternatives(ranked.groups.name), order } };
    }
    // "Con nuôi/con trưởng/con thứ hai của X là ai". "Con cả/con thứ hai của tôi", "con nuôi/con riêng của tôi" cũng nhận
    // (bảng xưng hô không có "con nuôi", "con riêng"); "con ruột/con trai của tôi" để tra xưng hô.
    const typed = TYPED_CHILD.match(withoutAsk(text)) || BARE_CHILD.match(text);
    const kind = typed ? childFilterOf(typed.groups.kind) : null;
    if (kind && (kind.order || OWN_LIST_FILTERS.has(kind.childFilter) || !isSelf(typed.groups.name))) {
        const sex = typed.groups.sex ? childFilterOf(typed.groups.sex) : {};
        const targetName = isSelf(typed.groups.name) ? ['tôi'] : makeNameAlternatives(typed.groups.name);
        return { intent: 'list_children', confidence: 0.88, entities: { targetName, ...sex, ...kind } };
    }
    const countedOf = COUNT_OF_PARENT.match(text);
    if (countedOf) {
        const filter = countedOf.groups.kind ? childFilterOf(countedOf.groups.kind) : {};
        const targetName = isSelf(countedOf.groups.name) ? ['tôi'] : makeNameAlternatives(countedOf.groups.name);
        return { intent: 'list_children', confidence: 0.88, entities: { targetName, count: true, ...filter } };
    }
    // "X có mấy con nuôi/con trai"
    const counted = COUNT_CHILDREN.match(text);
    if (counted && !isSelf(counted.groups.name)) {
        const filter = counted.groups.kind ? childFilterOf(counted.groups.kind) : {};
        return { intent: 'list_children', confidence: 0.88, entities: { targetName: makeNameAlternatives(counted.groups.name), count: true, ...filter } };
    }

    const found = CHILDREN_OF.map((childrenOf) => childrenOf.match(text)).find(Boolean);
    const target = found ? found.groups.name : '';
    // "Con của tôi", "Tôi có mấy người con": người hỏi là gốc, để tra xưng hô xử lý.
    if (!target || isSelf(target)) return null;
    return { intent: 'list_children', confidence: 0.88, entities: { targetName: makeNameAlternatives(target) } };
}

const HUSBAND = words('^chồng$');
const COUNT_SPOUSES = words('^(?<name>.+?) có (?:mấy|bao nhiêu) (?:(?:người|bà|ông|đời) )?(?<who>vợ|chồng)(?: không)?$');
const MARRIED_TO = words('^(?<name>.+?) (?:lấy|cưới|kết hôn với) (?:ai|người nào)$');
const RANKED_WIFE = words('^(?:ai là )?(?<rank>vợ (?:lẽ|bé|hai|ba|thứ \\S+|sau|kế|cả|đầu|trước)) của (?<name>.+?)$');
const FIRST_WIFE = words('\\b(?:cả|đầu|trước)$');
const SPOUSE_OF = words('^(?<who>vợ|chồng) của (?<name>.+?)$');
// "Vợ chú Nam là ai", "Chồng cô Út là ai", "Vợ Trần Văn Nam là ai" (không có "của"; trước đây tra thông tin người tên
// "Vợ chú Nam" hoặc trả thông tin ông Nam). Vế sau không được là "tôi" hay bắt đầu bằng vợ/chồng ("vợ chồng ông Hòa").
const SPOUSE_BARE = words('^(?<who>vợ|chồng) (?<name>.+?)$');
const SPOUSE_WORD = words('^(?:vợ|chồng|của)\\b');
const SELF_INSIDE = words('\\b(?:tôi|mình|tui|tớ)\\b');
function spouseWithoutOf(text) {
    const found = SPOUSE_BARE.match(text);
    if (!found) return null;
    const name = found.groups.name.trim();
    return name && !SPOUSE_WORD.test(name) && !SELF_INSIDE.test(name) && !isSelf(name) ? found : null;
}
// "Vợ của cháu trai tôi", "chồng của cháu nội tôi": đích là một nhóm cháu của người hỏi, không phải tên người
// ("gái tôi", "nội tôi"). Người cháu lọc theo giới: chữ "trai/gái" nếu có, không thì theo "vợ của" (nam) / "chồng của" (nữ).
const SPOUSE_KIN_SELF = words('^(?:các |những |đứa |thằng )?(?<kin>cháu(?: nội| ngoại)?|con|em|anh|chị)(?: (?<sex>trai|gái))?(?: của)? {self}$');
const SPOUSE_KIN_KEYS = ['cháu nội', 'cháu ngoại', 'con', 'em', 'anh', 'chị'].map((key) => [words(`^${key}$`), key]);
const [GIRL, GRANDCHILD] = [words('^gái$'), words('^cháu')];
function spouseKin({ kin, sex }, type) {
    const key = SPOUSE_KIN_KEYS.find(([pattern]) => pattern.test(kin))?.[1] || 'cháu';
    const gender = sex ? (GIRL.test(sex) ? 2 : 1) : (type === 'husband' ? 2 : 1);
    return { key, gender, label: `${key}${sex ? (gender === 2 ? ' gái' : ' trai') : ''}` };
}
// "Lý Thị Mơ là vợ ai?", "Trần Văn Nam là chồng của ai?": hỏi người bên kia của hôn nhân.
const SPOUSE_OF_WHOM = words('^(?<name>.+?) là (?<who>vợ|chồng)(?: của)? (?:ai|người nào)$');
// "Cô tôi lấy chồng chưa?", "Đinh Văn Lâm có vợ chưa": hỏi vợ/chồng (trước đây trả lời "cô bạn là …").
const HAS_SPOUSE = words('^(?<name>.+?) (?:đã )?(?:(?:có|lấy|cưới) (?<who>vợ|chồng)|{marriage})(?: chưa| hay chưa| rồi chưa| không| hay không)$');

function parseSpouse(message) {
    const text = cutHead(stripQuestionNoise(message), NAME_HEAD);
    const spouseType = (who) => (HUSBAND.test(who) ? 'husband' : 'wife');
    // "X có mấy vợ/chồng"
    const count = COUNT_SPOUSES.match(text);
    if (count && !isSelf(count.groups.name)) {
        return {
            intent: 'find_spouse',
            confidence: 0.86,
            entities: { spouseType: spouseType(count.groups.who), targetName: makeNameAlternatives(count.groups.name), count: true },
        };
    }
    const has = HAS_SPOUSE.match(text);
    if (has && isSelf(has.groups.name)) return { intent: 'find_spouse', confidence: 0.84, entities: { spouseType: spouseType(has.groups.who), targetName: ['tôi'] } };
    if (has) {
        const descendants = require('./descendantMarriage').parseDescendantMarriage(has.groups.name);
        if (descendants) return descendants;
        return { intent: 'find_spouse', confidence: 0.84, entities: { spouseType: spouseType(has.groups.who), targetName: makeNameAlternatives(has.groups.name) } };
    }
    const ofWhom = SPOUSE_OF_WHOM.match(text);
    if (ofWhom && !isSelf(ofWhom.groups.name)) {
        const other = HUSBAND.test(ofWhom.groups.who) ? 'wife' : 'husband';
        return { intent: 'find_spouse', confidence: 0.86, entities: { spouseType: other, targetName: makeNameAlternatives(ofWhom.groups.name) } };
    }
    // "Đinh Thị Mai lấy ai", "ông Hòa cưới ai": hỏi vợ/chồng của X (giới tính tự suy ra từ dữ liệu).
    const marry = MARRIED_TO.match(text);
    if (marry && !isSelf(marry.groups.name)) {
        return { intent: 'find_spouse', confidence: 0.84, entities: { spouseType: 'wife', targetName: makeNameAlternatives(marry.groups.name) } };
    }
    // "Vợ lẽ/vợ cả/vợ hai của X là ai"
    const ranked = RANKED_WIFE.match(withoutAsk(text));
    if (ranked) {
        const rank = FIRST_WIFE.test(ranked.groups.rank) ? 'first' : 'secondary';
        const targetName = isSelf(ranked.groups.name) ? ['tôi'] : makeNameAlternatives(ranked.groups.name);
        return { intent: 'find_spouse', confidence: 0.86, entities: { spouseType: 'wife', rank, targetName } };
    }
    const spouse = SPOUSE_OF.match(withoutAsk(text)) || spouseWithoutOf(withoutAsk(text));
    if (!spouse) return null;
    const relative = SPOUSE_KIN_SELF.match(spouse.groups.name.trim());
    if (relative && (!relative.groups.sex || GRANDCHILD.test(relative.groups.kin))) {
        const type = spouseType(spouse.groups.who);
        return { intent: 'find_spouse', confidence: 0.86, entities: { spouseType: type, targetName: ['tôi'], ofKin: spouseKin(relative.groups, type) } };
    }
    return {
        intent: 'find_spouse',
        confidence: 0.88,
        entities: {
            spouseType: spouseType(spouse.groups.who),
            targetName: makeNameAlternatives(spouse.groups.name),
        },
    };
}

// Câu không dấu "ai la ba cua X": giữ cách hiểu của bản cũ (cha).
const WHO_IS_PARENT = words('^ai là (?<who>cha|bố|ba|mẹ|cha mẹ|bố mẹ) của (?<name>.+)$');
const PARENT_OF = words('^(?<who>cha mẹ|bố mẹ|ba mẹ|ba má|cha|bố|ba|ông già|mẹ|má|bà già) (?:của )?(?<name>.+?) (?:là ai|tên (?:là )?gì)$');
const PARENT_PAIR = words('^(?<who>cha mẹ|bố mẹ|ba mẹ|ba má) (?:của )?(?<name>.+?) (?:là ai|tên (?:là )?gì)$');
const DESCENDANT_WORDS = words('\\b(?:con cháu|hậu duệ)\\b');
// "Đinh Văn Nam là con của ai?", "Chú Lâm là con nhà ai": hỏi cha mẹ của người đó (trước đây unknown).
const CHILD_OF = words('^(?<name>.+?) là con (?:trai |gái |nuôi )?(?:của )?(?:ai|nhà ai|người nào|ông bà nào)$');
const MOTHER = words('\\b(?:mẹ|má|bà già)\\b');
const FATHER = words('\\b(?:cha|bố|ba|ông già)\\b');

function parentTypeOf(who) {
    if (!MOTHER.test(who)) return 'father';
    return FATHER.test(who) ? 'both' : 'mother';
}

// "Ai sinh ra bố tôi?", "Ai đẻ ra chú Nam"
const WHO_GAVE_BIRTH = words('^ai (?:là người )?(?:đã )?(?:sinh|đẻ) ra (?<name>.+?)(?: vậy| thế)?$');

// "Cha nuôi của tôi là ai?", "Mẹ nuôi của Đinh Văn Phúc tên gì?", "Ai là bố nuôi của X?" (trước đây cắt nhầm tên "nuôi của tôi").
const ADOPTIVE_PARENT = words('^(?:ai là )?(?<who>cha mẹ|bố mẹ|ba mẹ|ba má|cha|bố|ba|mẹ|má) nuôi (?:của )?(?<name>.+?)$');

function parseAdoptiveParents(text) {
    const found = ADOPTIVE_PARENT.match(withoutAsk(text));
    if (!found) return null;
    const targetName = isSelf(found.groups.name) ? ['tôi'] : makeNameAlternatives(found.groups.name);
    return { intent: 'find_parents', confidence: 0.86, entities: { parentType: parentTypeOf(found.groups.who), adoptive: true, targetName } };
}

function parseParents(message) {
    const stripped = stripQuestionNoise(message);
    const adoptive = parseAdoptiveParents(stripped);
    if (adoptive) return adoptive;
    const bare = cutHead(stripped, NAME_HEAD);
    // Sau khi bỏ "tên", câu "tên mẹ chú Nam" thiếu đuôi hỏi mà PARENT_OF cần.
    const text = bare === stripped ? bare : `${withoutAsk(bare)} là ai`;
    const born = WHO_GAVE_BIRTH.match(text);
    if (born) {
        const targetName = isSelf(born.groups.name) ? ['tôi'] : makeNameAlternatives(born.groups.name);
        return { intent: 'find_parents', confidence: 0.86, entities: { parentType: 'both', targetName } };
    }
    const asked = WHO_IS_PARENT.match(text);
    if (asked) {
        return {
            intent: 'find_parents',
            confidence: 0.88,
            entities: {
                parentType: parentTypeOf(asked.groups.who),
                targetName: makeNameAlternatives(asked.groups.name),
            },
        };
    }
    const childOf = CHILD_OF.match(text);
    if (childOf) {
        const targetName = isSelf(childOf.groups.name) ? ['tôi'] : makeNameAlternatives(childOf.groups.name); // "tôi": như "Bố mẹ tôi là ai"
        return { intent: 'find_parents', confidence: 0.86, entities: { parentType: 'both', targetName } };
    }
    const found = sentenceMode(text) === 'accented' ? PARENT_OF.match(text) : PARENT_PAIR.match(text);
    if (!found) return null;
    return {
        intent: 'find_parents',
        confidence: 0.86,
        entities: {
            parentType: parentTypeOf(found.groups.who),
            targetName: makeNameAlternatives(found.groups.name),
        },
    };
}

module.exports = {
    parseChildStatus,
    parseChildren,
    parseSpouse,
    parseParents,
};
