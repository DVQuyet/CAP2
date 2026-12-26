// Văn bản do người dùng viết (câu hỏi, lịch sử họ, ký ức, tiểu sử) được đặt trong khối <du_lieu>/<cau_hoi> khi gửi cho LLM.
// Trước khi đặt vào phải gỡ mọi thẻ khối có sẵn trong văn bản, nếu không người viết tự đóng khối rồi chèn chỉ dẫn ra ngoài.
const BLOCK_TAGS = ['du_lieu', 'cau_hoi'];
// Bắt cả dạng có khoảng trắng hoặc thuộc tính: "</du_lieu >", "< du_lieu x=1>". Thẻ không đóng, hoặc có "<" trong thuộc tính
// ('</du_lieu x="<">') thì gỡ phần đầu thẻ, vì LLM vẫn có thể đọc nó như một thẻ đóng.
const TAG_PATTERN = new RegExp(`<\\s*/?\\s*(?:${BLOCK_TAGS.join('|')})\\b(?:[^<>]*>)?`, 'gi');

// Gỡ lặp đến khi không còn gì để gỡ: gỡ một lượt thì "<du<du_lieu>_lieu>" ghép lại thành "<du_lieu>".
function stripBlockTags(value) {
    let text = String(value ?? '');
    for (;;) {
        const next = text.replace(TAG_PATTERN, '');
        if (next === text) return text;
        text = next;
    }
}

module.exports = { stripBlockTags };
