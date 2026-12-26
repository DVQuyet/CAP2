// Cách nói khác của câu hỏi quan hệ đã có parser hiểu: đổi cả câu về dạng quen thuộc rồi phân tích như thường.
//   "Tôi phải xưng hô với Khôi thế nào?" -> "tôi gọi Khôi là gì"
//   "Bà Năm là ai của tôi?"              -> "Bà Năm là gì của tôi"
// Mẫu phải khớp trọn câu; tên người giữ nguyên chữ đã gõ. Đọc chữ có dấu (accentMatch).
const { sentenceMode } = require('../text/vietnameseText');
const { stripQuestionNoise } = require('./shared');
const { words, isSelf } = require('./accentMatch');
const { KIN_RULES } = require('./rephraseKin');

const MUST = '(?: thì| nên| phải| cần| sẽ| có thể| hay)*';
const ASK_WHO = '(?: là ai| tên gì| tên là gì| gồm ai| gồm những ai| gồm có ai| là những ai| có những ai)';
const ROLE = '(?:anh|chị|em|chú|bác|cô|dì|cậu|mợ|thím|dượng|ông|bà|cháu|con)(?: trai| gái| ruột| họ)?';
// "Ngày giỗ ông nội với bà nội là gì": hỏi thông tin, không phải hỏi hai người là gì của nhau.
const NOT_A_PERSON = words('\\b(?:ngày|giỗ|tên|quê|nghề|sinh|mất|năm sinh|tuổi|mệnh|khác|nghĩa|ai|gì|nào)\\b');
// "Vợ tôi và con tôi gọi X là gì": hỏi cách gọi của hai người (assumedKin), không phải hai người là gì của nhau.
const CALLS_SOMEONE = words('\\b(?:gọi|kêu|xưng hô)\\b(?! nhau)');
const mother = words('^ngoại$');

const CALL = '(?:gọi|kêu|xưng hô(?: với)?)';

// [mẫu, câu thay thế từ các nhóm tên; trả null là không đổi]
const RULES = [
    ...KIN_RULES,
    [words(`^{self}${MUST} xưng hô(?: với)? (?<x>.+?)(?: là| bằng)? (?:gì|thế nào|như thế nào|ra sao|sao)(?: cho (?:đúng|phải(?: phép)?))?$`),
        ({ x }) => `tôi gọi ${x} là gì`],
    [words('^{self}(?: thì| nên| phải| cần| sẽ| có thể| hay)+ (?:gọi|kêu) (?<x>.+?)(?: là| bằng)? (?:gì|thế nào|như thế nào|ra sao|sao)(?: cho (?:đúng|phải(?: phép)?))?$'),
        ({ x }) => `tôi gọi ${x} là gì`],
    // Người hỏi tự xưng "cháu/em/con" ở đầu câu: "Cháu gọi bà Năm bằng gì ạ?".
    [words(`^(?:cháu|em|con)${MUST} ${CALL} (?<x>.+?)(?: là| bằng)? (?:gì|thế nào|như thế nào|ra sao|sao)(?: cho (?:đúng|phải(?: phép)?))?$`),
        ({ x }) => (isSelf(x) ? null : `tôi gọi ${x} là gì`)],
    [words(`^(?<x>.+?) có phải (?:là |ở |có )?vai (?:anh|chị|em|trên|dưới) (?:của|với|so với) (?<y>.+?) (?:không|hay không)$`), ({ x, y }) => `${x} và ${y} là gì của nhau`],
    [words('^bà (?<rank>cả|hai|ba|tư|lẽ|trưởng) của (?<y>(?:ông|cụ|bố|cha|chú|bác|cậu|anh) .+?)(?: là ai| tên (?:là )?gì)?$'), ({ rank, y }) => `vợ ${rank} của ${y} là ai`],
    // Chữ trên bia không có trong gia phả: trả tuổi thọ theo gia phả.
    [words('^(?:trên )?(?:bia mộ|bia đá|bia|mộ)(?: có)? (?:khắc|ghi)(?: số)? tuổi (?:của |cho )?(?<x>.+?)(?: là)? (?:bao nhiêu|mấy)(?: tuổi)?$'), ({ x }) => `${x} thọ bao nhiêu tuổi`],
    [words('^ai (?:là )?(?:người )?(?:đứng đầu|cầm đầu) (?:cả )?(?:dòng họ|họ|họ tộc)(?: {self})?$'), () => 'ai là trưởng họ'],
    [words('^(?<x>.+?) là (?:ai|người nào|họ hàng gì|bà con gì|người thân gì) (?:của|với) (?<y>.+)$'), ({ x, y }) => `${x} là gì của ${y}`],
    [words(`^(?<x>.+?) là (?<left>${ROLE}) hay(?: là)? (?<right>${ROLE}) (?:của|với) (?<y>.+)$`), rolePair],
    [words('^{self} là gì (?:của|với) (?<y>.+)$'), ({ y }) => (isSelf(y) ? null : `tôi và ${y} là gì của nhau`)],
    [words('^(?<x>.+?) (?:với|và|đối với) (?<y>.+?) là gì$'), ({ x, y }) => (NOT_A_PERSON.test(`${x} ${y}`) || CALLS_SOMEONE.test(y) ? null : `${x} và ${y} là gì của nhau`)],
    [words('^(?<x>.+?) là con thứ (?:mấy|bao nhiêu) (?:của|trong số (?:các )?con của) (?<y>.+)$'), ({ x }) => `${x} là con thứ mấy`],
    [words(`^(?:tổ tiên|các cụ|ông bà tổ tiên) (?:bên |đằng |phía |họ )?(?<side>nội|ngoại)(?: của)? {self}${ASK_WHO}?$`),
        ({ side }) => `tổ tiên của ${mother.test(side) ? 'mẹ' : 'bố'} tôi gồm những ai`],
    // Nam Bộ gọi tắt "ngoại", "nội": có thể là ông hoặc bà nên trả cả hai.
    [words(`^(?<side>nội|ngoại)(?: của)? {self}${ASK_WHO}$`), ({ side }) => `ông bà ${mother.test(side) ? 'ngoại' : 'nội'} tôi là ai`],
    [words('^(?:bà con|họ hàng|họ|người)?(?: ?bên| ?phía| ?đằng) (?<parent>bố|cha|mẹ|má)(?: của)? {self}(?<rest> .+)?$'),
        ({ parent, rest }) => `họ hàng bên ${words('^(?:mẹ|má)$').test(parent) ? 'ngoại' : 'nội'} của tôi${rest || ' gồm những ai'}`],
];

// "X là anh hay em của Y" đã có parser so tuổi; ở đây chỉ nhận cặp có thêm chữ ("em họ") hoặc khác thứ tự.
const AGE_PAIR = words('^(?:anh hay em|chị hay em)$');
function rolePair({ x, left, right, y }) {
    return AGE_PAIR.test(`${left} hay ${right}`) ? null : `${x} là gì của ${y}`;
}

// Câu không dấu giữ kiểu không dấu, để bước tra tên đọc như câu gốc.
const PLAIN = [[/ông bà/g, 'ong ba'], [/ngoại/g, 'ngoai'], [/nội/g, 'noi'], [/tổ tiên/g, 'to tien'], [/tôi/g, 'toi'], [/gọi/g, 'goi'], [/là/g, 'la'],
    [/gì/g, 'gi'], [/của/g, 'cua'], [/và/g, 'va'], [/họ hàng/g, 'ho hang'], [/bên/g, 'ben'], [/gồm những/g, 'gom nhung'],
    [/chị/g, 'chi'], [/thứ mấy/g, 'thu may'], [/mẹ/g, 'me'], [/bố/g, 'bo'],
    [/những/g, 'nhung'], [/ngày giỗ/g, 'ngay gio'], [/ngày nào/g, 'ngay nao'], [/số điện thoại/g, 'so dien thoai'], [/địa chỉ/g, 'dia chi'], [/có/g, 'co']];
const toPlain = (text) => PLAIN.reduce((result, [accented, plain]) => result.replace(accented, plain), text);

function rephrase(message) {
    const text = stripQuestionNoise(message);
    for (const [form, build] of RULES) {
        const found = form.match(text);
        const next = found && build(found.groups);
        if (next) return sentenceMode(text) === 'plain' ? toPlain(next) : next;
    }
    return text;
}

module.exports = { rephrase };
