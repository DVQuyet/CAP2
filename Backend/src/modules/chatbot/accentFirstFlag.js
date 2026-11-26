// Cờ CHATBOT_ACCENT_FIRST (mặc định tắt tới bước L14): bật thì trợ lý đọc câu bằng các parser trên chữ có dấu
// (text/relationshipParser.js và intents/*.js); tắt thì dùng bản cũ bỏ dấu (relationshipQueryParser.js, intents/legacy/).
// Đọc biến môi trường mỗi lần gọi để test bật/tắt được trong cùng tiến trình.
const accentFirst = () => /^(1|true|on)$/i.test(String(process.env.CHATBOT_ACCENT_FIRST || ''));

module.exports = { accentFirst };
