// Danh sách thành viên theo một đặc điểm ghi trong gia phả: quê quán, con nuôi, sống thọ nhất, chưa ghi vợ/chồng.
// Trước đây các câu này đi tra tên người, báo ngoài phạm vi hoặc không hiểu. Đọc chữ có dấu (accentMatch).
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');

const SCOPE = '(?:trong (?:họ|dòng họ|gia phả)(?: mình| ta| tôi)? )?';
const WHO = '(?:có )?(?:những )?(?:ai|người nào)';
const END = '(?: trong (?:họ|dòng họ|gia phả)(?: mình| ta| tôi)?)?(?: không| vậy| thế| nhỉ| ạ)?$';
const HOMETOWN = [
    words(`^${SCOPE}${WHO} (?:có )?(?:quê(?: quán)?|nguyên quán)(?: gốc)?(?: ở| tại)? (?<place>.+?)${END}`),
    words(`^${SCOPE}(?:những người|danh sách người) (?:có )?(?:quê(?: quán)?|nguyên quán)(?: ở| tại)? (?<place>.+?)${END}`),
];
const NOT_A_PLACE = words('^(?:đâu|ở đâu|nào|gì|không)(?: |$)|\\bđâu$');
const ADOPTED = [
    words(`^${SCOPE}${WHO} (?:là )?con nuôi${END}`),
    words(`^${SCOPE}(?:có )?(?:bao nhiêu|mấy|những) (?:người )?con nuôi(?: nào)?${END}`),
    words(`^${SCOPE}(?:có )?con nuôi nào${END}`),
];
const LONGEST = '(?:thọ nhất|sống thọ nhất|sống lâu nhất|đại thọ nhất)';
const LONGEVITY = [
    words(`^${SCOPE}(?:ai|người nào) (?:là người )?${LONGEST}${END}`),
    words(`^(?:người|cụ|thành viên) ${LONGEST}(?: (?:trong |của )?(?:họ|dòng họ|gia phả)(?: mình| ta| tôi)?)? là (?:ai|người nào)${END}`),
];
const UNMARRIED = words(`^${SCOPE}${WHO} (?:còn )?(?:(?<word>chưa (?:có )?(?:vợ|chồng|gia đình)|chưa lập gia đình|chưa kết hôn|độc thân))${END}`);
// "Ai có tên bắt đầu bằng chữ H?"
const INITIAL = words(`^${SCOPE}${WHO} (?:có )?tên (?:gọi )?bắt đầu (?:bằng|với) (?:chữ(?: cái)? )?(?<letter>\\p{L}{1,3})${END}`);
const WIFE = words('vợ$');
const HUSBAND = words('chồng$');

const intent = (entities) => ({ intent: 'member_list', confidence: 0.86, graphOnly: true, entities });
const firstMatch = (forms, text) => forms.map((form) => form.match(text)).find(Boolean);

function parseMemberList(message) {
    const text = stripQuestionNoise(message);
    const initial = INITIAL.match(text);
    if (initial) return intent({ kind: 'initial', letter: initial.groups.letter });
    const home = firstMatch(HOMETOWN, text);
    if (home && !NOT_A_PLACE.test(home.groups.place)) return intent({ kind: 'hometown', place: home.groups.place.trim() });
    if (firstMatch(ADOPTED, text)) return intent({ kind: 'adopted' });
    if (firstMatch(LONGEVITY, text)) return intent({ kind: 'longevity' });
    const single = UNMARRIED.match(text);
    if (!single) return null;
    const word = single.groups.word;
    return intent({ kind: 'unmarried', gender: WIFE.test(word) ? 1 : HUSBAND.test(word) ? 2 : null });
}

module.exports = { parseMemberList };
