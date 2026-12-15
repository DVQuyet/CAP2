// "Nhà chú Nam có mấy người?", "Gia đình tôi gồm những ai?": hỏi gia đình của một người, không phải đếm cả dòng họ
// (trước đây các câu "có mấy người" bị trả bằng tổng số thành viên của gia phả). Đọc chữ có dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const HEAD = '^(?:trong )?(?:nhà|gia đình)(?: của)? (?<name>.+?)';
const ENDING = '(?: tất cả| cả thảy| vậy| nhỉ| thế| ạ)?$';
const MEMBERS = words(`${HEAD}(?: hiện| thì)? (?:có (?:tất cả |cả thảy )?(?:bao nhiêu|mấy) (?:người|thành viên|khẩu|nhân khẩu)|(?:gồm|có)(?: có)?(?: những)? (?:ai|người nào)|gồm những người nào)${ENDING}`);
// "Nhà chú Nam có mấy người con?": là câu hỏi con của chú Nam.
const CHILDREN = words(`${HEAD} có (?:bao nhiêu|mấy) (?:người |đứa )?(?<kind>con trai|con gái|con)${ENDING}`);
// Không phải gia đình của một người: nhà thờ họ, nhà nội/ngoại, nhà vợ/chồng (bên thông gia), "nhà ta".
const NOT_PERSON = words('\\bthờ\\b|\\bhọ\\b|^(?:bên )?(?:nội|ngoại)(?: tôi| mình)?$|^(?:vợ|chồng)(?! chồng)\\b|^ta$|\\bdòng\\b');
// "Nhà vợ tôi có mấy người?": gia đình cha mẹ của vợ/chồng người hỏi (trước đây trả tổng số cả dòng họ).
const SPOUSE_SIDE = words('^(?<spouse>vợ|chồng)(?: tôi| mình| tui)?$');
const CHILD_FILTERS = { 'con trai': 'son', 'con gái': 'daughter' };

function parseHousehold(message) {
    const text = stripQuestionNoise(message);
    const kids = CHILDREN.match(text);
    const found = kids || MEMBERS.match(text);
    const name = found && found.groups.name.trim();
    const spouse = !kids && name && SPOUSE_SIDE.match(name);
    if (spouse) {
        const person = { self: true, names: [], spouseSide: spouse.groups.spouse.toLocaleLowerCase('vi') };
        return { intent: 'household', confidence: 0.86, graphOnly: true, entities: { person } };
    }
    if (!name || NOT_PERSON.test(name)) return null;
    const self = isSelf(name);
    if (!kids) {
        const person = self ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) };
        return { intent: 'household', confidence: 0.86, graphOnly: true, entities: { person } };
    }
    if (self) return null; // "nhà tôi có mấy con": để parser câu con của người hỏi xử lý.
    const childFilter = CHILD_FILTERS[kids.groups.kind.toLowerCase()];
    return {
        intent: 'list_children',
        confidence: 0.86,
        entities: { targetName: makeNameAlternatives(name), count: true, ...(childFilter ? { childFilter } : {}) },
    };
}

module.exports = { parseHousehold };
