// "Tôi có họ hàng gì với X không?", "Tôi với X có họ hàng không?", "X có phải bà con của tôi không?" (L15):
// hỏi CÓ/KHÔNG về quan hệ họ hàng; handler tìm đường ngắn nhất trên đồ thị gia phả.
// "Tôi và X có họ hàng gì không", "A với B có họ với nhau không" giữ cho parseCompareRelationship như trước.
// Đọc chữ có dấu (accentMatch), dùng ở cả hai chế độ cờ CHATBOT_ACCENT_FIRST; không bỏ dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const ASK_NO = '(?:không|hay không|hông|ko|chăng)';
const KIN = '(?:quan hệ họ hàng|họ hàng|bà con|họ)(?: gì| nào)?';
// Người hỏi đứng trước: "Tôi có (phải là) họ hàng gì với/của X không".
const SELF_FIRST = words(`^{self} (?:có|có phải|là) (?:là )?${KIN} (?:với|của) (?<other>.+?) ${ASK_NO}$`);
// Người kia đứng trước: "X có phải họ hàng của tôi không", "X có họ với tôi không".
const OTHER_FIRST = words(`^(?<other>.+?) (?:có|có phải|là) (?:là )?${KIN} (?:với|của) {self} ${ASK_NO}$`);
// Hai người nối bằng "với/và": "Tôi với X có họ hàng không", "A và B có phải bà con không".
const PAIR = words(
    `^(?<left>.+?) (?:với|và) (?<right>.+?) (?:có|có phải|là) (?:là )?(?:quan hệ họ hàng|họ hàng|bà con(?: gì)?)(?: với nhau)? ${ASK_NO}$`,
);

const side = (value) => (isSelf(value) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(value) });

function result(left, right) {
    if (left.self && right.self) return null;
    if ((!left.self && !left.names.length) || (!right.self && !right.names.length)) return null;
    return {
        intent: 'kinship_check',
        confidence: 0.86,
        graphOnly: true,
        entities: { personAName: left.names, personASelf: left.self, personBName: right.names, personBSelf: right.self },
    };
}

function parseKinshipCheck(message) {
    const text = stripQuestionNoise(message);
    const selfFirst = SELF_FIRST.match(text);
    if (selfFirst) return result({ self: true, names: [] }, side(selfFirst.groups.other.trim()));
    const otherFirst = OTHER_FIRST.match(text);
    if (otherFirst) return result({ self: true, names: [] }, side(otherFirst.groups.other.trim()));
    const pair = PAIR.match(text);
    if (pair) return result(side(pair.groups.left.trim()), side(pair.groups.right.trim()));
    return null;
}

module.exports = { parseKinshipCheck };
