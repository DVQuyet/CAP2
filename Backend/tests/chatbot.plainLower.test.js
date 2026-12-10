// L14 bước 4: các bản bỏ dấu tự viết trong chatbot (answerGroundingService, chatbotController, dataIntentHandlers,
// typingNormalizer, vietnameseKinshipRules) thay bằng vietnameseText.plainLower. Kết quả phải giống hệt các bản cũ.
const test = require('node:test');
const assert = require('node:assert/strict');

const { plainLower } = require('../src/modules/chatbot/text/vietnameseText');

// Các bản cũ (đã xóa khỏi src), giữ ở đây làm mốc so sánh.
const MARKS = new RegExp('[\\u0300-\\u036f]', 'g');
const OLD = {
    // answerGroundingService.stripDiacritics, vietnameseKinshipRules.normalizeVietnamese (trước bước gộp khoảng trắng)
    dToD: (value) => String(value || '').normalize('NFD').replace(MARKS, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(),
    // chatbotController.stripAccents/normalizeName, dataIntentHandlers, typingNormalizer.stripMarks
    dGi: (value) => String(value || '').normalize('NFD').replace(MARKS, '').replace(/đ/gi, 'd').toLowerCase(),
    // chatbotController.normalizeShortcutMessage (trước bước bỏ dấu câu)
    lowerFirst: (value) => String(value || '').trim().toLowerCase().normalize('NFD').replace(MARKS, '').replace(/đ/g, 'd'),
};

const SAMPLES = [
    'Trần Văn Hùng', 'ĐINH CÔNG THÀNH', 'Đỗ Thị Hóa', 'đám giỗ ông nội', 'Nguyễn Thị Hoà', 'Cảm ơn!', '  Xin chào bạn  ',
    'Giỗ đầu là gì?', '', null, undefined, 'Trần Văn Hùng'.normalize('NFD'), 'Thông tin về Lê Thị Út, 1972',
];

test('plainLower giống hệt các bản bỏ dấu cũ', () => {
    for (const sample of SAMPLES) {
        assert.equal(plainLower(sample), OLD.dToD(sample), `dToD ${JSON.stringify(sample)}`);
        assert.equal(plainLower(sample), OLD.dGi(sample), `dGi ${JSON.stringify(sample)}`);
        assert.equal(plainLower(String(sample || '').trim()), OLD.lowerFirst(sample), `lowerFirst ${JSON.stringify(sample)}`);
    }
});
