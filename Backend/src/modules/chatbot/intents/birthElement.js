// Mệnh (nạp âm) theo năm sinh âm lịch: "Tôi mệnh gì?", "Ông Tổ tuổi gì, mệnh gì?", "Sinh năm 1984 là mệnh gì?".
// Câu bói toán, hợp tuổi, xem ngày cũng nhận ở đây để trả lời lịch sự là trợ lý không xem. Đọc chữ có dấu.
// Con giáp của một người ("X tuổi con gì") vẫn do intents/zodiac.js nhận.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail, isSelf } = require('./accentMatch');

const END = '(?: trong ngũ hành)?(?: vậy| nhỉ| thế| ạ| hả)*$';
const IS = '(?: (?:là|thì|thuộc|mang|có))?';
const SIGN = '(?:tuổi|cầm tinh|năm) (?:con )?gì';
const ELEMENT = '{element}(?: ngũ hành)?(?: là)? (?:gì|nào)';
const ASKS = [
    words(`^(?<name>.+?)${IS} ${ELEMENT}(?:,?(?: và)? ${SIGN})?${END}`),
    words(`^{element} (?:của )?(?<name>.+?)(?: là)? (?:gì|nào|{element} gì)${END}`),
];
const NAME_TAIL = words(`,?${IS} ${SIGN},?(?: và)?${IS}$`); // "Trần Thị Mai tuổi gì, mệnh gì"
const BIRTH_TAIL = words(',? sinh (?:vào )?(?:năm )?\\d{4}$');
const YEAR = words(`^(?:(?:người|con|bé|em bé|trẻ|ai) )?(?:sinh )?(?:vào )?(?:năm )?(?<year>\\d{4})(?: âm lịch)?${IS}`
    + ` (?:${ELEMENT}(?:,?(?: và)? ${SIGN})?|(?:${SIGN}|con gì)(?:,?(?: và)?${IS} ${ELEMENT})?)${END}`);
// "Năm nay là năm con gì?", "Tết năm sau là năm gì?": can chi của năm âm lịch, không phải của một người.
const THIS_YEAR = words(`^(?:tết )?năm (?<which>nay|này|sau|tới|ngoái|trước)(?: âm lịch)?${IS} (?:${SIGN}|con giáp (?:gì|nào)|con gì|${ELEMENT})(?:,?(?: và)?${IS} (?:${ELEMENT}|${SIGN}))?${END}`);
const NEXT = words('^(?:sau|tới)$');
const LAST = words('^(?:ngoái|trước)$');
const NOT_PERSON = words('^(?:.*\\b)?(?:ai|người nào|năm (?:nay|sau|ngoái|tới)|giỗ|lễ|tết)(?:\\b.*)?$');

// "Xem ngày cưới của bố mẹ tôi" là xem ngày đã ghi, không phải chọn ngày: để intents/marriageDate.js nhận.
const PAST_WEDDING = 'cưới(?! của (?:bố mẹ|ba mẹ|cha mẹ|thầy u|thầy mẹ|ông bà nội|ông bà ngoại)(?: của)?(?: tôi| mình| tui)?$)';
const FORTUNE = [
    '\\b(?:xem|coi) (?:bói|tử vi|phong thủy|số mệnh|vận mệnh|vận hạn)\\b|\\bbói toán\\b|\\btử vi\\b',
    '\\b(?:hợp|kỵ|khắc|xung) (?:tuổi|mệnh|mạng)\\b|\\b(?:tuổi|mệnh) .+ hợp nhau\\b|\\b(?:tuổi|mệnh) (?:có )?hợp (?:với|không)\\b',
    '\\b(?:ngày|giờ) (?:tốt(?! nghiệp)|đẹp|hoàng đạo|hắc đạo)\\b',
    `\\b(?:xem|coi|chọn) (?:ngày|giờ) (?:${PAST_WEDDING}|ăn hỏi|động thổ|khởi công|nhập trạch|khai trương|xuất hành|chuyển nhà|bốc mộ|sang cát|an táng)\\b`,
    '\\b(?:phạm|bị|gặp|dính) (?:tam tai|kim lâu|hoang ốc)\\b|\\bsao (?:gì |nào )?chiếu\\b',
].map((source) => words(source));

const intent = (entities, confidence = 0.86) => ({ intent: 'birth_element', confidence, graphOnly: true, entities });

// "mang" gõ không dấu trong câu có dấu không phải "mạng": "Giỗ ông Nam mang gì?".
const isPlainMang = (found) => /^mang$/i.test(found.groups.element || '');

// "Bia mộ khắc tuổi của ông nội": "khắc" là khắc chữ, không phải xung khắc.
const CARVED = words('\\b(?:bia|mộ|bia mộ|bia đá)(?: .+)? (?:khắc|có khắc|ghi) ');

function parseBirthElement(message) {
    const text = stripQuestionNoise(message);
    const current = THIS_YEAR.match(text);
    if (current && !isPlainMang(current)) {
        return intent({ kind: 'current_year', offset: NEXT.test(current.groups.which) ? 1 : LAST.test(current.groups.which) ? -1 : 0 });
    }
    if (!CARVED.test(text) && FORTUNE.some((form) => form.test(text))) return intent({ kind: 'fortune' });
    const byYear = YEAR.match(text);
    if (byYear && !isPlainMang(byYear)) return intent({ kind: 'year', year: Number(byYear.groups.year) });
    const found = ASKS.map((form) => form.match(text)).find(Boolean);
    if (!found || isPlainMang(found)) return null;
    const name = cutTail(cutTail(found.groups.name, NAME_TAIL), BIRTH_TAIL).trim();
    if (!name || NOT_PERSON.test(name)) return null;
    return intent({ kind: 'person', person: isSelf(name) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) } });
}

module.exports = { parseBirthElement };
