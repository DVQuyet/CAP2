// Luật đổi câu bổ sung cho intents/rephrase.js (lượt 26/12/2026): mỗi luật khớp TRỌN câu rồi trả câu dạng quen thuộc.
//   "Tôi phải gọi X là gì mà X gọi tôi là gì?"  -> "tôi và X là gì của nhau" (trả cả hai chiều)
//   "X là anh em gì với Y?"                     -> "X là gì của Y"
//   "Kể tên các chắt của cụ X"                  -> "chắt của cụ X là những ai"
//   "Cúng cơm ông nội vào bữa nào?"             -> "ngày giỗ của ông nội là ngày nào"
//   "Cho xin số zalo của chú Dần"               -> "số điện thoại của chú Dần là gì" (câu trả lời từ chối theo quyền)
const { words, isSelf } = require('./accentMatch');
const { isKinOfSelf } = require('../text/relationshipParser');

const CALL = '(?:gọi|kêu|xưng hô với)';
const HOW = '(?:thế nào|như thế nào|ra sao|làm sao|sao cho đúng|là gì|bằng gì)';
const LIST_HEAD = '(?:kể tên|liệt kê|kể ra|kể|cho (?:tôi |mình )?biết(?: tên)?|danh sách)(?: tất cả)?(?: (?:các|những))?';
const RELATED = '(?:anh em|chị em|anh chị em|bà con|họ hàng|người nhà)';
const DAY = '(?:bữa|ngày|hôm) (?:nào|mấy|bao nhiêu)';
const CONTACT = '(?:số zalo|zalo|số máy|số đt|số facebook|facebook|nick facebook|nick zalo)';
const CONTACT_ANY = `(?:${CONTACT}|số điện thoại|sđt|điện thoại|email|địa chỉ(?: nhà)?)`;
const EMAIL = words('^email$');
const ADDRESS = words('^địa chỉ');
const contactField = (what) => (EMAIL.test(what) ? 'email' : ADDRESS.test(what) ? 'địa chỉ' : 'số điện thoại');
const askContact = ({ what, x }) => `${contactField(what)} của ${x} là gì`;
const CALENDAR_DAY = '(?:(?:bữa|ngày|hôm) (?:nào|mấy|bao nhiêu)(?: (?:âm|dương)(?: lịch)?)?|(?:bữa|ngày) (?:âm|dương)(?: lịch)? (?:nào|mấy|bao nhiêu))';
const NOT_A_PERSON = words('\\b(?:tới|này|sau|nay|mai|nào|gì|ai|không|chưa|sắp|tiếp|họ|dòng họ|gia phả|gần|năm|tháng|tuần|ngày|hôm|đầu|khi|mấy|bao|còn|cần|làm|cúng|là|vào)\\b');
const startsUpper = (text) => /^\p{Lu}/u.test(text);
// "bố vợ Phan Văn Thắng" -> "bố vợ của Phan Văn Thắng": cách gọi hai chữ đứng ngay trước họ tên viết hoa.
const TWO_WORD_KIN = '(?:(?:bố|cha|mẹ) (?:vợ|chồng)|con (?:dâu|rể|trai|gái)|(?:anh|em) rể|(?:chị|em) dâu|(?:anh|em) trai|(?:chị|em) gái)';
const KIN_THEN_NAME = words(`^(?<kin>${TWO_WORD_KIN}) (?<name>.+ .+)$`);
function withOf(text) {
    const found = KIN_THEN_NAME.match(text);
    return found && startsUpper(found.groups.name) ? `${found.groups.kin} của ${found.groups.name}` : text;
}

const KIN_RULES = [
    [words(`^{self}(?: thì| nên| phải| cần| sẽ| có thể)* ${CALL} (?<x>.+?)(?: là| bằng)? gì(?:,| mà| và| còn| rồi| thì)+ .+? (?:gọi|kêu)(?: lại)? {self}(?: là| bằng)? gì$`), ({ x }) => `tôi và ${x} là gì của nhau`],
    [words(`^(?<x>.+?) (?:và|với) (?<y>.+?) là ${RELATED}(?: họ| ruột)?(?: với nhau| của nhau)?(?: à| hả| ạ| nhỉ| phải không| đúng không)?$`), ({ x, y }) => `${x} và ${y} là gì của nhau`],
    [words('^(?:đời|thế hệ)(?: thứ)? (?<generation>\\d{1,2}) có (?:bao nhiêu|mấy) con (?<sex>trai|gái)$'), ({ generation, sex }) => `đời thứ ${generation} có bao nhiêu ${sex === 'trai' ? 'nam' : 'nữ'}`],
    [words('^trong(?: hai người)? (?<x>.+? (?:và|với) .+?),? (?<rest>ai .+)$'), ({ x, rest }) => `giữa ${x} ${rest}`],
    [words(`^(?<who>${TWO_WORD_KIN} .+ .+?) (?<rest>(?:sinh|mất) .+|(?:bao nhiêu|mấy) tuổi)$`), ({ who, rest }) => (withOf(who) === who ? null : `${withOf(who)} ${rest}`)],
    [words('^tháng (?<month>\\d{1,2})(?: này| tới| năm nay)?(?: thì)?(?: có)? (?:những )?(?:sinh nhật (?:của )?(?:ai|những ai|người nào)|ai (?:có )?sinh nhật)$'), ({ month }) => `những ai sinh tháng ${month}`],
    [words(`^{self} (?:và|với) (?<x>.+?)(?: thì| nên| phải)* (?:gọi|kêu|xưng hô(?: với)?) nhau ${HOW}$`), ({ x }) => `tôi và ${x} là gì của nhau`],
    [words(`^(?<x>.+?) (?:và|với) {self}(?: thì| nên| phải)* (?:gọi|kêu|xưng hô(?: với)?) nhau ${HOW}$`), ({ x }) => `tôi và ${x} là gì của nhau`],
    [words(`^(?<x>.+?) là ${RELATED}(?: họ)? (?:gì|kiểu gì|thế nào|như thế nào|ra sao) (?:với|của) (?<y>.+)$`), ({ x, y }) => `${x} là gì của ${y}`],
    [words(`^${LIST_HEAD} {kin} của (?<y>.+)$`), ({ kin, y }) => (isSelf(y) ? null : `${kin} của ${y} là những ai`)],
    [words(`^(?:ngày )?cúng cơm (?:của |cho )?(?<x>.+?)(?: là| vào| nhằm| rơi vào)* ${DAY}$`), ({ x }) => `ngày giỗ của ${x} là ngày nào`],
    [words('^(?:ngày giỗ|đám giỗ|giỗ) (?:của )?(?<x>.+?)(?: là| vào| nhằm| rơi vào)* bữa (?:nào|mấy)$'), ({ x }) => `ngày giỗ của ${x} là ngày nào`],
    // "Ngày giỗ của ông nội tôi" không có phần hỏi: hỏi ngày giỗ của người đó, không phải giỗ sắp tới của cả họ.
    [words('^(?:ngày giỗ|đám giỗ|giỗ) (?<of>của )?(?<x>.+)$'), ({ of, x }) => ((of || isKinOfSelf(x)) && !NOT_A_PERSON.test(x) ? `ngày giỗ của ${x} là ngày nào` : null)],
    [words('^(?<x>.+?) có (?:tất cả|tổng cộng|cả thảy|hết thảy) (?<rest>(?:bao nhiêu|mấy) .+)$'), ({ x, rest }) => (isSelf(x) ? null : `${x} có ${rest}`)],
    // "Bà nội tôi sinh được mấy người con?": trước đây đếm cả dòng họ.
    [words('^(?<x>.+?) (?:sinh|đẻ)(?: được| ra| hạ)? (?:tất cả |tổng cộng )?(?:mấy|bao nhiêu) (?:(?:người|đứa|mụn) )?con(?<kind> trai| gái)?$'), ({ x, kind }) => (isSelf(x) ? null : `${x} có mấy người con${kind || ''}`)],
    [words(`^(?<year>(?:năm nay|năm tới|năm sau|sang năm) )?(?:ngày giỗ|đám giỗ|giỗ) (?:của )?(?<x>.+?)(?: là| vào| nhằm| rơi vào| trúng)* ${CALENDAR_DAY}$`), ({ year, x }) => (NOT_A_PERSON.test(x) ? null : `ngày giỗ của ${x} ${(year || '').toLocaleLowerCase('vi')}là ngày nào`)],
    [words(`^sinh nhật (?:của )?(?<x>.+?)(?: là| vào| nhằm| rơi vào| trúng)* ${DAY}$`), ({ x }) => (NOT_A_PERSON.test(x) ? null : `${withOf(x)} sinh ngày nào`)],
    // "Bác dâu tôi tên gì": vợ của bác trai.
    [words('^bác dâu(?: của)? (?<x>.+?)(?: là ai| tên (?:là )?gì)$'), ({ x }) => `vợ của bác trai ${isSelf(x) ? x : `của ${x}`} là ai`],
    [words(`^(?:cho )?(?:{self} )?xin (?<what>${CONTACT_ANY})(?: của)? (?<x>.+)$`), askContact],
    [words(`^(?<what>${CONTACT}|địa chỉ nhà)(?: của)? (?<x>.+?)(?: là gì| là bao nhiêu| số mấy| ở đâu)?$`), askContact],
    [words(`^(?<x>.+?) có (?<what>${CONTACT})(?: không)?$`), askContact],
    // "Anh trai của vợ Tạ Văn Khoa": thiếu chữ "của" trước tên người (viết hoa).
    [words('^(?<a>.+ của (?:vợ|chồng|bố|cha|mẹ|con trai|con gái|con dâu|con rể)) (?<x>.+)$'), ({ a, x }) => (startsUpper(x) ? `${a} của ${x}` : null)],
];

module.exports = { KIN_RULES };
