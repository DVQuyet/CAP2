// Câu hỏi một nhóm họ hàng mà bảng xưng hô một từ chưa trả lời được. Đọc chữ có dấu (accentMatch).
//   terms    "Tôi có mấy cô mấy chú?", "Kể tên các cô dì chú bác của tôi", "Các cậu của tôi là ai?"
//   callers  "Những ai gọi tôi bằng anh?"
//   role_of  "Ông Bình là em của ai?"
//   in_laws  "Thông gia của ông Hưng là ai?", "Chị em dâu của mẹ tôi", "Anh em cọc chèo của bố tôi"
//   cousins  "Anh em con chú con bác của tôi", "anh em con cô con cậu", "anh em con dì con già"
//   step_parent  "Mẹ kế của bố tôi là ai?"
//   heir     "Cháu đích tôn của ông Hưng là ai?"
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutHead, isSelf, removeAll } = require('./accentMatch');
const { splitKinshipTerms } = require('../kinshipTermService');

const WHO = '(?: (?:là|gồm|gồm có|có)?(?: ?những| ?các)? ?(?:ai|người nào|bao nhiêu người|mấy người)| tên gì| tên là gì)';
const LIST_HEAD = '(?:kể tên|liệt kê|cho (?:tôi )?biết|kể|danh sách)(?: tên)?(?: tất cả)?(?: (?:các|những|mấy))?';
const TERMS = [
    words('^{self} có (?:tất cả )?(?:mấy|bao nhiêu) (?<kin>.+?)(?: tất cả)?$'),
    words(`^(?:các|những|mấy) (?<kin>.+?)(?: của)? {self}${WHO}?$`),
    words(`^${LIST_HEAD} (?<kin>.+?)(?: của)? {self}$`),
    words(`^(?<kin>.+?)(?: của)? {self}${WHO}$`),
];
const LINKS = words('\\b(?:mấy|bao nhiêu|và|với|các|những|người)\\b');

// "Ai phải gọi bố tôi bằng bác?": người được gọi có thể là người khác.
const CALLERS = words('^(?:những |có những |trong họ |có )*(?:ai|người nào)(?: trong (?:họ|dòng họ|nhà))?(?: phải| thì)? (?:gọi|kêu) (?<name>.+?) (?:bằng|là) (?<term>.+?)(?: không)?$');
// "Ông Bình là em của ai?": những người mà với họ, ông Bình là em.
const ROLE_OF = words('^(?<name>.+?) là (?<term>(?:em|anh|chị)(?: trai| gái| ruột| họ)?|chú|bác|cô|dì|cậu|mợ|thím|dượng) của (?:ai|những ai|người nào|những người nào)(?: vậy| thế)?$');

const OWNER = '(?:(?: của)? {self}| (?:của|với) (?<owner>.+?))';
const IN_LAWS = [
    ['co_parents', '(?:ông bà |bà con |nhà )?(?:thông gia|sui gia|sui|thông gia với nhau)'],
    ['sisters', '(?:các )?(?:chị em|chị em bạn|bạn) dâu'],
    ['brothers', '(?:các )?(?:anh em |bạn |anh em bạn )?(?:cọc chèo|cột chèo|đồng hao)'],
].map(([kind, source]) => [kind, words(`^(?:ai là )?${source}${OWNER}${WHO}?$`)]);
const COUSINS = [
    ['father_brothers', 'con chú(?:,)?(?: và)? con bác|con bác(?:,)?(?: và)? con chú|thúc bá'],
    ['cross', 'con cô(?:,)?(?: và)? con cậu|con cậu(?:,)?(?: và)? con cô|cô cậu'],
    ['mother_sisters', 'con dì(?:,)?(?: và)? con già|con dì con dà|đôi con dì|con dì'],
].map(([kind, source]) => [kind, words(`^(?:ai là )?(?:các |những )?(?:anh chị em|anh em|chị em) (?:họ )?(?:${source})${OWNER}${WHO}?$`)]);
const STEP = words(`^(?:ai là )?(?<step>mẹ kế|mẹ ghẻ|dì ghẻ|bố dượng|cha dượng|cha ghẻ|bố ghẻ)${OWNER}${WHO}?$`);
const STEP_MOTHER = words('^(?:mẹ|dì) ');
// "Em nuôi của tôi là ai?": con nuôi của cha mẹ người được hỏi.
const ADOPTED = words(`^(?:ai là )?(?:các )?(?<kin>anh chị em|anh em|chị em|anh|chị|em)(?: (?<sex>trai|gái))? nuôi${OWNER}${WHO}?$`);
const HEIR = [
    words(`^(?:ai là )?(?:cháu )?(?:đích tôn|trưởng tôn)${OWNER}(?: là (?:ai|người nào)| tên (?:là )?gì)?$`),
    words('^(?<owner>.+?) (?:đã )?có (?:cháu )?(?:đích tôn|trưởng tôn) (?:chưa|không)$'),
    words('^.+? có phải (?:là )?(?:cháu )?(?:đích tôn|trưởng tôn) của (?<owner>.+?) (?:không|hay không)$'),
];

const intent = (entities) => ({ intent: 'kin_group', confidence: 0.86, graphOnly: true, entities });
const ownerOf = ({ self, owner }) => (self || isSelf(owner) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(owner.trim()) });

const ELDER = words('^anh$|^chị$');
const YOUNGER = words('^em$');
const [BROTHER, SISTER] = [words('^anh$|^trai$'), words('^chị$|^gái$')];
const siblingKind = ({ kin, sex }) => ({
    title: `${kin}${sex ? ` ${sex}` : ''} nuôi`.toLocaleLowerCase('vi'),
    age: ELDER.test(kin) ? 'elder' : YOUNGER.test(kin) ? 'younger' : null,
    gender: BROTHER.test(sex || kin) ? 1 : SISTER.test(sex || kin) ? 2 : null,
});

function ownedGroup(text) {
    for (const [mode, forms] of [['in_laws', IN_LAWS], ['cousins', COUSINS]]) {
        for (const [kind, form] of forms) {
            const found = form.match(text);
            if (found) return intent({ mode, kind, person: ownerOf(found.groups) });
        }
    }
    const step = STEP.match(text);
    if (step) return intent({ mode: 'step_parent', kind: STEP_MOTHER.test(step.groups.step) ? 'mother' : 'father', person: ownerOf(step.groups) });
    const adopted = ADOPTED.match(text);
    if (adopted) return intent({ mode: 'adopted_siblings', kind: siblingKind(adopted.groups), person: ownerOf(adopted.groups) });
    const heir = HEIR.map((form) => form.match(text)).find(Boolean);
    return heir ? intent({ mode: 'heir', person: ownerOf(heir.groups) }) : null;
}

// Mỗi từ phải là một cách gọi rõ nghĩa. Một từ thì trả về đúng ý định tra xưng hô sẵn có.
function termGroup(text) {
    const at = TERMS.map((form, index) => [form.match(text), index]).find(([found]) => found);
    if (!at) return null;
    const { terms, rest } = splitKinshipTerms(removeAll(at[0].groups.kin, LINKS));
    if (!terms.length || rest.length || terms.some((term) => term.keys.length !== 1)) return null;
    const keys = [...new Set(terms.map((term) => term.keys[0]))];
    const count = at[1] === 0;
    if (keys.length > 1 && /\s(?:của|cua)\s/u.test(at[0].groups.kin)) return null; // "em của bố": chuỗi quan hệ
    // "em dâu bố tôi" không có "của" cũng là chuỗi; danh sách thật thì có "mấy/và/các" hoặc toàn từ một tiếng cùng bậc.
    if (keys.length > 1 && !(count || LINKS.test(text) || keys.every((key) => ELDERS.has(key)))) return null;
    if (keys.length === 1) {
        return at[1] === 3 ? null : { intent: 'find_by_kinship', confidence: 0.88, entities: { kinshipTerm: keys[0], ambiguousTerms: null, count, strict: Boolean(terms[0].strict) } };
    }
    return keys.every((key) => ELDERS.has(key)) || LINKS.test(at[0].groups.kin) ? intent({ mode: 'terms', keys }) : null;
}
const ELDERS = new Set(['cô', 'dì', 'chú', 'bác', 'cậu', 'mợ', 'thím', 'dượng']);

function parseKinGroup(message) {
    const text = cutHead(stripQuestionNoise(message), words('^(?:hãy|vui lòng|giúp tôi) '));
    const owned = ownedGroup(text);
    if (owned) return owned;
    const callers = CALLERS.match(text);
    if (callers) {
        const { terms, rest } = splitKinshipTerms(callers.groups.term);
        return terms.length === 1 && !rest.length && terms[0].keys.length === 1 ? intent({ mode: 'callers', term: terms[0].keys[0], person: ownerOf({ owner: callers.groups.name }) }) : null;
    }
    const role = ROLE_OF.match(text);
    const key = role && splitKinshipTerms(role.groups.term).terms[0]?.keys;
    if (key?.length === 1) return intent({ mode: 'role_of', term: key[0], person: ownerOf({ owner: role.groups.name }) });
    return termGroup(text);
}

module.exports = { parseKinGroup };
