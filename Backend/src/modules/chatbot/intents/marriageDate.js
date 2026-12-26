// "Chú Nam cưới năm nào?", "Bố mẹ tôi cưới ngày nào?", "Ngày cưới của X": hỏi ngày cưới ghi trong gia phả.
// Trước đây câu này không hiểu, hoặc "Bố mẹ tôi cưới ngày nào" chỉ liệt kê cha mẹ. Đọc chữ có dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail, isSelf } = require('./accentMatch');

const WHEN = '(?:(?:vào )?(?:năm|ngày|tháng) (?:nào|mấy|bao nhiêu)|khi nào|bao giờ|lúc nào|hồi nào)';
const MARRY = '(?:cưới (?:nhau|vợ|chồng)|cưới|kết hôn|lấy nhau|lấy vợ|lấy chồng|thành hôn|lập gia đình)';
const END = '(?: vậy| thế| nhỉ| ạ)?$';
const ASKS = words(`^(?<name>.+?) (?:đã )?(?:tổ chức )?${MARRY} (?:từ |vào )?${WHEN}${END}`);
const DAY_OF = words(`^(?:(?:xem|coi) )?ngày (?:cưới|kết hôn|thành hôn) (?:của )?(?<name>.+?)(?: là)?(?: ${WHEN}| ngày mấy)?${END}`);
// Câu phong tục hoặc chung chung: "nên cưới năm nào", "tuổi Dần cưới năm nào".
const NOT_PERSON = words('^(?:nên|phải|kiêng|tuổi|năm|tháng|ngày|đám|khi|người ta|con gái|con trai)(?: |$)');
const COUPLE = words('^(?<who>bố mẹ|ba mẹ|cha mẹ|thầy u|thầy mẹ|ông bà nội|ông bà ngoại)(?: của)?(?: tôi| mình| tui)?$');
const SELF_TAIL = words(' (?:của )?(?:tôi|mình|tui)$');

function coupleOf(who) {
    const key = who.toLocaleLowerCase('vi');
    if (key === 'ông bà nội') return 'paternal';
    return key === 'ông bà ngoại' ? 'maternal' : 'parents';
}

function parseMarriageDate(message) {
    const text = stripQuestionNoise(message);
    const found = ASKS.match(text) || DAY_OF.match(text);
    const name = found && found.groups.name.trim();
    if (!name || NOT_PERSON.test(name)) return null;
    const couple = COUPLE.match(name);
    const entities = {};
    if (couple) entities.couple = coupleOf(couple.groups.who);
    else if (isSelf(name)) entities.self = true;
    else {
        const target = cutTail(name, SELF_TAIL);
        // "chú Nam" tra theo tên; "ông nội tôi" giữ cả cụm để tra theo xưng hô.
        entities.targetName = target === name ? makeNameAlternatives(name) : [name];
    }
    return { intent: 'marriage_date', confidence: 0.86, graphOnly: true, entities };
}

module.exports = { parseMarriageDate };
