// "Chú Nam làm gì?", "bố tôi đang làm gì?", "chu nam lam gi": câu này có thể hỏi nghề nghiệp hoặc việc đang làm.
// Gia phả không có mục nào trong hai mục đó nên handler nói rõ cả hai giới hạn (không đoán một nghĩa) và đọc tiểu sử nếu có.
// Chỉ nhận khi chủ ngữ mở đầu bằng xưng hô/danh xưng ("chú Nam", "bố tôi") hoặc là họ tên viết hoa, để không bắt nhầm
// câu hỏi việc cần làm ("Cúng giỗ cần làm gì?", "Tôi nên làm gì?"). Hàm thuần, đọc chữ có dấu (accentMatch).
const { words } = require('./accentMatch');

const ACTIVITY = words('^(?<name>.+?) (?<now>(?:hiện |bây giờ |giờ |dạo này )?(?:đang |hiện nay |hiện giờ ))?làm (?:gì|chi)(?: đó)?(?: vậy| thế| nhỉ| ạ)?$');
const TITLED = words('^(?:{title}|{kin})(?: |$)');
const FULL_NAME = /^\p{Lu}\p{Ll}*(?: \p{Lu}\p{Ll}*)+$/u;
const NOT_PERSON = words('(?:^| )(?:phải|cần|nên|sẽ|để|muốn|có thể|thường)(?: |$)');

// Cùng giao diện với words(): match(text) -> { groups: { name, now } } hoặc null.
function match(text) {
    const found = ACTIVITY.match(text);
    if (!found) return null;
    const name = found.groups.name.trim();
    if (!(TITLED.test(name) || FULL_NAME.test(name)) || NOT_PERSON.test(name)) return null;
    return { groups: { name, now: found.groups.now ? 'now' : '' } };
}

module.exports = { ACTIVITY_QUESTION: { match, test: (text) => Boolean(match(text)) } };
