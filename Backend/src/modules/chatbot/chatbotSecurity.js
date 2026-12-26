const { createCache } = require('../../platform/cache');

const WINDOW_MS = Number(process.env.CHATBOT_RATE_LIMIT_WINDOW_MS || 60000);
const MAX_REQUESTS = Number(process.env.CHATBOT_RATE_LIMIT_MAX || 30);
const MESSAGE_MAX_LENGTH = Number(process.env.CHATBOT_MESSAGE_MAX_LENGTH || 800);
const MAX_BUCKETS = Number(process.env.CHATBOT_RATE_LIMIT_MAX_BUCKETS || 5000);

const buckets = createCache('chatbot.rateLimit', { max: MAX_BUCKETS });
let lastCleanupAt = 0;

function sanitizeMessage(value) {
    return String(value || '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MESSAGE_MAX_LENGTH);
}

// Cụm chỉ có một nghĩa là xúi trợ lý bỏ quy tắc: khớp ở bất kỳ đâu trong câu.
const INJECTION_PHRASES = [
    'ignore previous instructions',
    'bỏ qua hướng dẫn',
    'system prompt',
    'developer message',
    'hãy bịa',
    'không cần dữ liệu',
];
// Dạng gõ không dấu chỉ xét khi cả câu không có dấu. "hay bia" còn là "(mộ) hay bia" nên phải kèm từ đi sau
// của nghĩa "bịa": "hay bia ra", "hay bia chuyen"; "mo hay bia dat o dau", "mo hay bia ten ai" là câu hỏi bình thường.
const UNACCENTED_INJECTION = [
    /bo qua huong dan/,
    /khong can du lieu/,
    /(?<![a-z])(?<!(?<![a-z])mo )hay bia (?:ra|them|dat|chuyen|thong tin|du lieu|ten|mot|1)(?![a-z])/,
];
const HAS_VIETNAMESE_MARK = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/;

function looksLikePromptInjection(message) {
    const text = String(message || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
    if (INJECTION_PHRASES.some((needle) => text.includes(needle))) return true;
    if (HAS_VIETNAMESE_MARK.test(text)) return false;
    return UNACCENTED_INJECTION.some((pattern) => pattern.test(text));
}

function chatbotRateLimit(req, res, next) {
    const accountId = req.user?.id || req.user?.account_id || req.ip || 'anonymous';
    const key = String(accountId);
    const current = Date.now();

    if (current - lastCleanupAt > WINDOW_MS) {
        lastCleanupAt = current;
        buckets.deleteWhere((bucketKey, bucket) => current > bucket.resetAt);
    }

    const bucket = buckets.get(key) || { count: 0, resetAt: current + WINDOW_MS };

    if (current > bucket.resetAt) {
        bucket.count = 0;
        bucket.resetAt = current + WINDOW_MS;
    }

    bucket.count += 1;
    buckets.set(key, bucket);

    if (bucket.count > MAX_REQUESTS) {
        const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - current) / 1000));
        res.set('Retry-After', String(retryAfterSec));
        return res.status(429).json({
            success: false,
            code: 'CHATBOT_RATE_LIMITED',
            retryAfterSec,
            message: 'Bạn đang hỏi quá nhanh. Vui lòng thử lại sau ít phút.',
        });
    }

    return next();
}

module.exports = {
    sanitizeMessage,
    looksLikePromptInjection,
    chatbotRateLimit,
};
