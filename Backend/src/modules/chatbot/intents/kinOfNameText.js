// Nói gọn không có "của": "vợ chú Nam", "chồng chị Hằng", "con cô Hạnh", "vợ Khôi" -> { relation, owner }.
// Dùng chung cho parser (intents/kinship.js) và bước tra người (kinOfName.js). Hàm thuần.
const { splitKinshipTerms } = require('../kinshipTermService');

const TITLES = 'ông|ong|bà|ba|cụ|cu|anh|chị|chi|em|cô|co|chú|chu|bác|bac|cậu|cau|dì|di|mợ|mo|thím|thim|dượng|duong';
const SHORT = [
    new RegExp('^(?<relation>vợ|vo|chồng|chong|con(?: (?:trai|gái|gai|dâu|dau|rể|re))?|bố|bo|mẹ|me|(?:em|anh) trai|(?:em|chị|chi) (?:gái|gai)'
        + `|(?:chị|chi|em) (?:dâu|dau)|(?:anh|em) (?:rể|re)) (?<owner>(?:${TITLES}) .+)$`, 'iu'),
    /^(?<relation>vợ|vo|chồng|chong) (?<owner>.+)$/iu,
];
const SELF = /^(?:tôi|toi|mình|minh|tui|tớ|của|cua)$/iu;

// Vế sau tối đa một danh xưng rồi tới tên người; "vợ chú tôi" không tính.
function splitShort(value) {
    const text = String(value || '').trim();
    const found = SHORT.map((form) => form.exec(text)).find(Boolean);
    if (!found) return null;
    const { terms, rest } = splitKinshipTerms(found.groups.owner);
    return terms.length <= 1 && rest.length && !/(?:^|\s)(?:của|cua)(?:\s|$)/iu.test(text) && !rest.some((word) => SELF.test(word)) ? found.groups : null;
}

module.exports = { splitShort };
