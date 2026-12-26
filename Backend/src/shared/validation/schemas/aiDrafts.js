// Schema AI soạn tiểu sử, bài viết và tóm tắt quỹ.
const { validate, v } = require('../validate');

// ---- AI soạn tiểu sử / lời tưởng niệm ----
const biographyDraft = validate({
    params: { id: v.id({ label: 'ID người', message: 'ID người không hợp lệ.' }) },
    body: {
        purpose: v.enum(['biography', 'memorial'], { label: 'mục đích' }),
        tone: v.enum(['formal', 'warm'], { label: 'giọng văn' }),
        length: v.enum(['short', 'medium'], { label: 'độ dài' }),
        language: v.enum(['vi', 'en'], { label: 'ngôn ngữ' }),
    },
});

const generatePostDraft = validate({
    body: {
        idea: v.string({ max: 1000, label: 'ý tưởng' }),
        event_id: v.string({ max: 80, pattern: /^[A-Za-z0-9_-]+$/, label: 'sự kiện' }),
        kind: v.enum(['meeting', 'anniversary', 'celebration', 'general'], { label: 'loại bài' }),
        tone: v.enum(['formal', 'friendly'], { label: 'giọng văn' }),
    },
});

const generateFundSummary = validate({
    body: {
        period: v.enum(['month', 'quarter', 'year'], { required: true, label: 'kỳ tóm tắt' }),
        from: v.date({ label: 'từ ngày' }),
        to: v.date({ label: 'đến ngày' }),
        clan_id: v.id({ label: 'ID dòng họ' }),
    },
});

module.exports = {
    biographyDraft, generatePostDraft, generateFundSummary,
};
