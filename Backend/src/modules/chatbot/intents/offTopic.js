// Câu chắc chắn ngoài phạm vi trợ lý gia phả: chuyện riêng tư, mật khẩu và giấy tờ, thời tiết, thể thao, nhờ làm việc khác.
// Đứng đầu thứ tự parser để chữ "quê", "không", "nhà" trong câu không bị đọc thành câu tra người. Đọc chữ có dấu.
// Mẫu phải có từ đặc trưng của chủ đề; câu nhắc tới gia phả, giỗ, lịch họ thì để các parser sau lo.
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');

const PRIVATE = words('\\b(?:bồ nhí|bồ bịch|bồ bé|ngoại tình|cặp bồ|nhân tình|tình nhân|con rơi|con rớt)\\b');
const SECRET = words('\\b(?:mật khẩu|mã pin|mã otp|số tài khoản|tài khoản ngân hàng|số thẻ|căn cước|cccd|chứng minh nhân dân|chứng minh thư)\\b');
const HELP = '(?:giùm|giúp|hộ|dùm|cho)';
const OTHER = [
    words(`^(?:hãy |bạn )?(?:đặt|mua|gọi|thuê)(?: ${HELP})?(?: {self})?(?: ${HELP})? (?:vé|xe|taxi|phòng|khách sạn|bàn|đồ ăn|hoa)\\b`),
    words('\\b(?:có mưa|trời mưa|mưa không|trời nắng|dự báo thời tiết|thời tiết|nhiệt độ)\\b'),
    words('\\b(?:world cup|bóng đá|tỷ số|tỉ số|vô địch|đội tuyển|ngoại hạng)\\b'),
    words('^(?:hãy |bạn )?(?:dịch|viết|soạn|làm)(?: (?:giùm|giúp|hộ|dùm|cho))?(?: {self})? .*(?:sang|bằng) tiếng \\p{L}+'),
    words('\\b(?:tổng thống|thủ tướng|chủ tịch nước|bộ trưởng)\\b'),
    words('\\b(?:giá vàng|chứng khoán|giá xăng|tỷ giá|tỉ giá|xổ số)\\b'),
];
// "đại hội thể thao của họ", "nhà thờ họ": còn dính dữ liệu dòng họ thì không từ chối ở đây.
const CLAN_DATA = words('\\b(?:gia phả|dòng họ|họ mình|trong họ|nhà thờ|từ đường|giỗ|sự kiện|lịch|sinh nhật|nhắc|kế hoạch|chuẩn bị)\\b');

const intent = (topic) => ({ intent: 'out_of_scope', confidence: 0.9, graphOnly: true, entities: { topic } });

function parseOffTopic(message) {
    const text = stripQuestionNoise(message);
    if (SECRET.test(text)) return intent('secret');
    if (PRIVATE.test(text)) return intent('private');
    return OTHER.some((form) => form.test(text)) && !CLAN_DATA.test(text) ? intent('other') : null;
}

const ASKABLE = 'Tôi có thể giúp tra quan hệ họ hàng, thông tin thành viên, ngày giỗ, sự kiện và lịch sử dòng họ.';
const ANSWERS = {
    secret: `Trợ lý không lưu và không cung cấp mật khẩu, tài khoản ngân hàng hay số giấy tờ của ai. ${ASKABLE}`,
    private: `Trợ lý không trả lời chuyện riêng tư như vậy của người trong họ. ${ASKABLE}`,
    other: `Câu này nằm ngoài phạm vi gia phả nên tôi chưa trả lời được. ${ASKABLE}`,
};

const handleOffTopic = ({ parsed }) => ({ success: true, intent: parsed.intent, answer: ANSWERS[parsed.entities.topic], confidence: parsed.confidence, people: [] });

module.exports = { parseOffTopic, handleOffTopic };
