// Cờ CHATBOT_ACCENT_FIRST (bật mặc định từ bước L14): trợ lý đọc câu bằng các parser trên chữ có dấu
// (text/relationshipParser.js và intents/*.js). Đặt 0/false/off để quay về bản cũ bỏ dấu (relationshipQueryParser.js,
// intents/legacy/) trong lúc chờ xóa bản cũ (L14 bước 2).
// Đọc biến môi trường mỗi lần gọi để test bật/tắt được trong cùng tiến trình.
const accentFirst = () => !/^(0|false|off)$/i.test(String(process.env.CHATBOT_ACCENT_FIRST || '').trim());

module.exports = { accentFirst };
