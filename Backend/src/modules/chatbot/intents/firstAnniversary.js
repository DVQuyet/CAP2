// Giỗ đầu (tiểu tường) của một người: "Giỗ đầu của ông nội là ngày nào?", "Giỗ đầu ông Đinh Văn Hòa vào ngày nào",
// "gio dau cua ong noi la ngay nao". Đọc chữ có dấu (accentMatch), không bỏ dấu.
// Người được hỏi tìm như câu "Ngày giỗ của X là ngày nào?" (parsePersonAnniversary): trả intent first_anniversary,
// handler firstAnniversaryHandler.js tính ngày giỗ đầu từ ngày mất (một năm âm lịch sau ngày mất).
// Trước đây câu này rơi vào parsePersonAnniversary với tên "đầu của ông nội" -> "chưa tìm thấy thành viên".
const { toNFC, sentenceMode } = require('../text/vietnameseText');
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');
const { parsePersonAnniversary } = require('./events');

const FIRST = '(?:giỗ đầu|đám giỗ đầu|ngày giỗ đầu|tiểu tường)';
const WHEN = '(?:(?:là |vào |rơi vào )?(?:ngày nào|hôm nào|khi nào|bao giờ|lúc nào|ngày mấy|năm nào))';
const FORMS = [
    // "Giỗ đầu của ông nội là ngày nào", "Giỗ đầu ông Hòa vào ngày nào"
    words(`^${FIRST} (?:của )?(?<subject>.+?) ${WHEN}$`),
    // "Ngày nào là giỗ đầu của ông nội"
    words(`^(?:ngày nào|khi nào|bao giờ) (?:là |đến |tới )?${FIRST} (?:của )?(?<subject>.+?)$`),
];

function parseFirstAnniversary(message) {
    const text = toNFC(stripQuestionNoise(message));
    const found = FORMS.map((form) => form.match(text)).find(Boolean);
    if (!found) return null;
    const subject = found.groups.subject.trim();
    const probe = sentenceMode(text) === 'plain' ? `ngay gio cua ${subject} la ngay nao` : `Ngày giỗ của ${subject} là ngày nào`;
    const base = parsePersonAnniversary(probe);
    if (!base || base.entities?.source === 'clan') return null; // giỗ tổ không có giỗ đầu
    return { ...base, intent: 'first_anniversary', graphOnly: true };
}

module.exports = { parseFirstAnniversary };
