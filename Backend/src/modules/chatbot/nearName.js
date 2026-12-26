// Câu hỏi lại khi không ai khớp đúng tên đã gõ, chỉ có người gần giống (memberSearchService.resolvePerson gắn nearMatch):
// "Không thấy ai tên "Đỗ Thị Hóa" trong gia phả. Có phải bạn hỏi Ngô Thị Hoa (đời 3...)?". Hàm thuần; nút chọn và câu chờ
// vẫn do luồng hỏi lại sẵn có dựng từ candidates.
const { askedName } = require('./plannedEntities');

const isNear = (candidates) => Boolean(candidates?.length) && candidates.every((item) => (item.raw || item).nearMatch);

// Parser có thể trả tên chữ thường ("đỗ thị hóa"): viết hoa chữ đầu mỗi tiếng khi hiện lại.
function shownName(subject) {
    const name = String(askedName(subject) || '').trim();
    return /\p{Lu}/u.test(name) ? name : name.replace(/(^|\s)(\p{L})/gu, (_, space, letter) => space + letter.toLocaleUpperCase('vi-VN'));
}

// labels: mô tả từng người, cùng thứ tự với candidates. ask: phần đang hỏi ("cha của"), bỏ trống thì hỏi về chính người đó.
// Trả null khi candidates là người khớp đúng tên (nơi gọi dùng câu "Có N người tên ..." như cũ).
function nearMatchAnswer({ subject, candidates, labels, ask = '' }) {
    if (!isNear(candidates)) return null;
    const name = shownName(subject);
    const head = `Không thấy ai tên ${name ? `"${name}"` : 'như vậy'} trong gia phả.`;
    const about = ask ? `${ask} ` : '';
    if (labels.length === 1) return `${head} Có phải bạn hỏi ${about}${labels[0]}? (bấm chọn hoặc trả lời "đúng")`;
    return `${head} Có phải bạn hỏi ${about}một trong những người gần giống tên này: ${labels.map((label, index) => `${index + 1}. ${label}`).join('; ')}? (bấm chọn hoặc trả lời số thứ tự)`;
}

module.exports = { nearMatchAnswer, isNear };
