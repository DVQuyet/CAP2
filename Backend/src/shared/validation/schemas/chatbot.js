const { validate, v } = require('../validate');
const { validateFeedbackBody } = require('../../../modules/chatbot/chatbotFeedbackService');

// Giữ cách cắt câu dài của sanitizeMessage và các tên trường tương thích của ứng dụng.
const message = v.string({ label: 'câu hỏi', trim: false, required: true, message: 'message là bắt buộc' });
const optionalSpeechText = v.string({ label: 'văn bản giọng nói', trim: false });
const clanId = v.id({ label: 'dòng họ' });
const currentMemberId = v.id({ label: 'người đang được chọn' });

const chatbotAsk = validate({ body: { message } });
const chatbotVoice = validate({ body: { transcript: optionalSpeechText, message: optionalSpeechText } });
const chatbotClearHistory = validate({
    query: { clanId, clan_id: clanId, currentMemberId, current_member_id: currentMemberId },
});
const chatbotFeedback = validate({
    params: { id: v.id({ required: true, message: 'id tin nhắn không hợp lệ' }) },
    checkBody: validateFeedbackBody,
});

module.exports = { chatbotAsk, chatbotVoice, chatbotClearHistory, chatbotFeedback };
