// Còn bao nhiêu ngày đến giỗ một người (L15): "Giỗ ông nội còn bao nhiêu ngày nữa?", "Còn mấy ngày nữa đến giỗ cụ Thành?",
// "bao giờ đến giỗ bà nội", "Chừng nào tới đám giỗ ông nội?", "gio ong noi con may ngay nua".
// Đọc chữ có dấu (accentMatch), dùng ở cả hai chế độ cờ CHATBOT_ACCENT_FIRST; không bỏ dấu. Người được hỏi tìm như câu
// "Ngày giỗ của X là ngày nào?" (parsePersonAnniversary bản có dấu): trả intent person_anniversary kèm entities.countdown,
// handler ngày giỗ sẵn có đổi ngày âm sang dương lần tới và đếm số ngày (anniversaryDates.js).
const { toNFC, sentenceMode } = require('../text/vietnameseText');
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');
const { parsePersonAnniversary } = require('./events');

const GIO = '(?:ngày giỗ|đám giỗ|giỗ|kỵ nhật|kị nhật)';
const SUBJECT = '(?:của )?(?<subject>.+?)';
const HOW_LONG = '(?:(?:bao nhiêu|mấy) (?:ngày|hôm|bữa)|bao lâu)';
const WHEN = '(?:bao giờ|khi nào|chừng nào|lúc nào|bao lâu nữa|mấy ngày nữa|mấy hôm nữa)';
const FORMS = [
    // "Giỗ ông nội còn bao nhiêu ngày nữa", "Đến giỗ cụ Thành còn mấy ngày"
    words(`^(?:(?:đến|tới) )?${GIO} ${SUBJECT} (?:là )?còn ${HOW_LONG}(?: nữa)?(?: thì đến| là đến)?$`),
    // "Còn mấy ngày nữa đến giỗ cụ Thành", "Bao nhiêu ngày nữa thì tới giỗ ông nội"
    words(`^(?:còn )?${HOW_LONG} nữa (?:(?:thì|là) )?(?:(?:đến|tới) )?${GIO} ${SUBJECT}$`),
    // "bao giờ đến giỗ bà nội", "Chừng nào tới đám giỗ ông nội"
    words(`^${WHEN}(?: thì| là)? (?:đến|tới) ${GIO} ${SUBJECT}$`),
];

function parseAnniversaryCountdown(message) {
    const text = toNFC(stripQuestionNoise(message));
    const found = FORMS.map((form) => form.match(text)).find(Boolean);
    if (!found) return null;
    const subject = found.groups.subject.trim();
    const probe = sentenceMode(text) === 'plain' ? `ngay gio cua ${subject} la ngay nao` : `Ngày giỗ của ${subject} là ngày nào`;
    const base = parsePersonAnniversary(probe);
    if (!base || base.entities?.preferEvent) return null;
    return { ...base, entities: { ...base.entities, countdown: true } };
}

module.exports = { parseAnniversaryCountdown };
