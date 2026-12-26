// Câu liệt kê người theo tuổi: "Ai trên 80 tuổi?", "Năm nay ai tròn 70 tuổi?", "Trong họ ai tuổi Thìn?",
// "Ai cùng tuổi với tôi?", "Ai lớn tuổi hơn ông Hưng?". Trước đây bị đọc là hỏi thông tin một người. Đọc chữ có dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, removeAll, cutTail, isSelf } = require('./accentMatch');

const SCOPE = words('\\btrong (?:họ|dòng họ|gia phả)(?: mình| ta| này)?\\b');
const FILLER = words('(?: không| vậy| nhỉ| thế| ạ)+$');
const WHO = '^(?:năm nay )?(?:có )?(?:những )?(?:ai|người nào)(?: còn sống)?(?: là người)?(?: đã| đang| năm nay)?';

const BOUND = words(`${WHO} (?<op>trên|hơn|ngoài|từ|dưới) (?<value>\\d{1,3}) tuổi(?: trở lên)?$`);
const TURNING = words(`${WHO} (?:tròn|lên|được|vào tuổi) (?<value>\\d{2,3})(?: tuổi)?(?: (?:trong )?năm nay)?$`);
const ZODIAC = words(`${WHO} (?:tuổi|cầm tinh)(?: con)? (?<animal>\\S+)$`);
const SAME_YEAR = words(`${WHO} (?:cùng tuổi|bằng tuổi|cùng năm sinh) (?:với )?(?<name>.+?)$`);
// "Ai cùng con giáp với tôi?": so theo năm âm lịch, khác "cùng tuổi" (cùng năm sinh).
const SAME_ANIMAL = words(`${WHO} (?:cùng|chung) (?:tuổi )?con giáp (?:với )?(?<name>.+?)$`);
// "gia": bước chuẩn hóa chính tả đổi "già" thành "gia" trước khi tới parser.
const COMPARED = words(`${WHO} (?<op>lớn tuổi|nhiều tuổi|cao tuổi|già|gia|nhỏ tuổi|ít tuổi|trẻ) hơn (?<name>.+?)$`);
const FROM = words('^từ$');
const UNDER = words('^dưới$');
const YOUNGER = words('^(?:nhỏ tuổi|ít tuổi|trẻ)$');
// "Ai lớn tuổi hơn, bố hay mẹ" là so hai người (parseAgeCompare).
const TWO_PEOPLE = words('(?:^,|\\b(?:hay|và|giữa)\\b)');

// Thứ tự Tý .. Hợi, khớp zodiacHandler.js.
const ANIMALS = ['tý|chuột', 'sửu|trâu', 'dần|hổ|cọp', 'mão|mẹo|mèo', 'thìn|rồng', 'tỵ|tị|rắn', 'ngọ|ngựa', 'mùi|dê', 'thân|khỉ', 'dậu|gà', 'tuất|chó', 'hợi|lợn|heo']
    .map((names) => words(`^(?:${names})$`));

function personSide(raw) {
    const name = raw.trim();
    if (!name || TWO_PEOPLE.test(name)) return null;
    return isSelf(name) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) };
}

function filterOf(text) {
    const bound = BOUND.match(text);
    if (bound) {
        const value = Number(bound.groups.value);
        if (UNDER.test(bound.groups.op)) return { type: 'under', value };
        return { type: 'over', value, inclusive: FROM.test(bound.groups.op) || / trở lên$/u.test(text) };
    }
    const turning = TURNING.match(text);
    if (turning) return { type: 'turning', value: Number(turning.groups.value) };
    const zodiac = ZODIAC.match(text);
    if (zodiac) {
        const hits = ANIMALS.map((animal, index) => (animal.test(zodiac.groups.animal) ? index : -1)).filter((index) => index >= 0);
        return hits.length === 1 ? { type: 'zodiac', branch: hits[0] } : null;
    }
    const animal = SAME_ANIMAL.match(text);
    if (animal) {
        const person = personSide(animal.groups.name);
        return person && { type: 'same_branch', person };
    }
    const same = SAME_YEAR.match(text);
    const compared = same ? null : COMPARED.match(text);
    const person = (same || compared) && personSide((same || compared).groups.name);
    if (!person) return null;
    if (same) return { type: 'same_year', person };
    return { type: YOUNGER.test(compared.groups.op) ? 'younger' : 'older', person };
}

function parseAgeList(message) {
    const text = cutTail(removeAll(stripQuestionNoise(message), SCOPE), FILLER);
    const filter = filterOf(text);
    return filter ? { intent: 'age_list', confidence: 0.86, graphOnly: true, entities: { filter } } : null;
}

module.exports = { parseAgeList };
