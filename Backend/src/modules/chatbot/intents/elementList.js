// Lọc người theo mệnh (ngũ hành nạp âm): "Những ai mệnh Kim?", "Mệnh Hỏa có những ai?", "Ai cùng mệnh với tôi?".
// Trước đây các câu này bị coi là ngoài phạm vi hoặc trả tổng số thành viên. Đọc chữ có dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const SCOPE = '(?:trong (?:họ|dòng họ|gia phả|cây)(?: mình| ta| tôi)?,? )?';
const INSIDE = '(?: trong (?:họ|dòng họ|gia phả|cây)(?: mình| ta| tôi)?)?';
const END = `${INSIDE}(?: không| vậy| thế| nhỉ| ạ)*$`;
const WHO = '(?:(?:liệt kê|danh sách|kể tên) )?(?:có )?(?:(?:những |các )?(?:ai|người nào|thành viên nào|người|thành viên)|(?:bao nhiêu|mấy) (?:người|thành viên))';
const HANH = '(?<hanh>kim|mộc|thủy|thuỷ|hỏa|hoả|thổ)';
const BY_ELEMENT = [
    words(`^${SCOPE}${WHO}(?: (?:là|thuộc|mang|có|người))* {element}(?: ngũ hành)? ${HANH}${END}`),
    words(`^${SCOPE}(?:người )?{element} ${HANH}${INSIDE},? (?:có |gồm |là )*(?:những )?(?:ai|người nào|bao nhiêu người|mấy người)${END}`),
];
const SAME = words(`^${SCOPE}${WHO} (?:cùng|chung|giống) {element} (?:với |như )?(?<name>.+?)${END}`);
const HANH_NAMES = [['Kim', 'kim'], ['Mộc', 'mộc'], ['Thủy', '(?:thủy|thuỷ)'], ['Hỏa', '(?:hỏa|hoả)'], ['Thổ', 'thổ']]
    .map(([name, source]) => [name, words(`^${source}$`)]);
const NOT_PERSON = words('^(?:ai|người nào|nhau)$');

const intent = (entities) => ({ intent: 'element_list', confidence: 0.86, graphOnly: true, entities });
// "mang" gõ không dấu trong câu có dấu không phải "mạng" (như intents/birthElement.js).
const isPlainMang = (found) => /^mang$/i.test(found.groups.element || '');

function parseElementList(message) {
    const text = stripQuestionNoise(message);
    const found = BY_ELEMENT.map((form) => form.match(text)).find(Boolean);
    if (found && !isPlainMang(found)) {
        const [name] = HANH_NAMES.find(([, form]) => form.test(found.groups.hanh)) || [];
        return name ? intent({ element: name }) : null;
    }
    const same = SAME.match(text);
    if (!same || isPlainMang(same) || NOT_PERSON.test(same.groups.name)) return null;
    const name = same.groups.name.trim();
    return intent({ person: isSelf(name) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) } });
}

module.exports = { parseElementList };
