// Quê quán của nhiều người: "Ai cùng quê với tôi?", "Tôi cùng quê với những ai?", "Có bao nhiêu người quê Hà Tĩnh?".
// "Những ai quê ở Quảng Nam?" vẫn do memberList.js nhận; cả hai trả lời ở hometownHandler.js. Đọc chữ có dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const SCOPE = '(?:trong (?:họ|dòng họ|gia phả)(?: mình| ta| tôi)? )?';
const WHO = '(?:có )?(?:những )?(?:ai|người nào)';
const END = '(?: trong (?:họ|dòng họ|gia phả)(?: mình| ta| tôi)?)?(?: không| vậy| thế| nhỉ| ạ)?$';
const HOME = '(?:quê(?: quán| hương)?|nguyên quán)';
const SAME_HOME = [
    words(`^${SCOPE}${WHO} (?:là )?(?:cùng|chung) ${HOME} (?:với |của )?(?<name>.+?)${END}`),
    words(`^${SCOPE}${WHO} (?:là )?đồng hương (?:với |của )?(?<name>.+?)${END}`),
    words(`^(?<name>.+?) (?:cùng|chung) ${HOME} với (?:những ai|ai|người nào)${END}`),
];
const COUNT_HOME = [
    words(`^${SCOPE}(?:có )?(?:bao nhiêu|mấy) (?:người|thành viên) (?:có )?${HOME}(?: gốc)?(?: ở| tại)? (?<place>.+?)${END}`),
    words(`^(?:người )?${HOME}(?: gốc)?(?: ở| tại)? (?<place>.+?) có (?:bao nhiêu|mấy) người${END}`),
];
const NOT_A_PLACE = words('^(?:đâu|nào|gì|không|nội|ngoại)(?: |$)|\\b(?:đâu|{self})$');
const NOT_PERSON = words('^(?:nhau|ai|những ai|gì|không)$');

const intent = (entities) => ({ intent: 'hometown_list', confidence: 0.86, graphOnly: true, entities });

function parseHometownList(message) {
    const text = stripQuestionNoise(message);
    const same = SAME_HOME.map((form) => form.match(text)).find(Boolean);
    if (same) {
        const name = same.groups.name.trim();
        if (NOT_PERSON.test(name)) return null;
        return intent({ person: isSelf(name) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) } });
    }
    const counted = COUNT_HOME.map((form) => form.match(text)).find(Boolean);
    const place = counted && counted.groups.place.trim();
    return place && !NOT_A_PLACE.test(place) ? intent({ place }) : null;
}

module.exports = { parseHometownList };
