// Các intent trả lời từ dữ liệu dòng họ (thông tin người, lịch sử, ký ức, thống kê, sự kiện,
// trò chuyện chung). Tách khỏi chatbotController để controller chỉ còn điều phối.
// Cửa vào chung; phần cài đặt nằm trong dataIntents/, chia theo loại câu hỏi.
const { handlePersonInfoIntent, handlePersonExistsIntent } = require('./dataIntents/personHandlers');
const { handleClanHistoryIntent, handleClanInfoIntent, handleMemoriesIntent, handleGeneralChatIntent } = require('./dataIntents/clanHandlers');
const { handleStatsIntent } = require('./dataIntents/statsHandler');
const { handleEventsIntent } = require('./dataIntents/eventsHandler');

function needsCurrentPersonAnswer() {
    return 'Bạn muốn hỏi theo người nào trong gia phả? Vui lòng chọn hoặc nhập tên của bạn trong cây.';
}

module.exports = {
    needsCurrentPersonAnswer,
    handlePersonInfoIntent,
    handlePersonExistsIntent,
    handleClanHistoryIntent,
    handleMemoriesIntent,
    handleStatsIntent,
    handleEventsIntent,
    handleGeneralChatIntent,
    handleClanInfoIntent,
};
