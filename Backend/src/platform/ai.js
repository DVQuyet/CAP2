// Điểm gọi Groq duy nhất của ứng dụng. Mã trong modules/ gọi LLM qua đây, không require groqClient trực tiếp.
// Hiện bọc chatbot/groqClient.js (model dự phòng, timeout, thử lại, log lỗi giới hạn) mà không đổi hành vi;
// các hàm tra cứu groqClient lúc gọi nên test thay thế được groqClient.callGroq như trước.
const groqClient = require('../modules/chatbot/groqClient');

// complete(systemPrompt, userContent, maxTokens, requestOptions, behavior) -> chuỗi hoặc null (không có key / lỗi).
function complete(systemPrompt, userContent, maxTokens, requestOptions, behavior) {
    return groqClient.callGroq(systemPrompt, userContent, maxTokens, requestOptions, behavior);
}

function isConfigured() {
    return groqClient.isGroqConfigured();
}

module.exports = {
    complete,
    isConfigured,
    // Tên cũ để chuyển từng module mà không đổi chữ ký.
    callGroq: complete,
    isGroqConfigured: isConfigured,
};
