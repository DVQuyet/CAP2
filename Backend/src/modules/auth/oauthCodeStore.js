const crypto = require('crypto');
const { createCache } = require('../../platform/cache');

// Đăng nhập Google/Facebook: callback chuyển hướng về frontend kèm mã dùng một lần thay cho JWT,
// để token không nằm trong URL (lịch sử trình duyệt, log, header Referer). Frontend đổi mã lấy token qua POST.
// Lưu trong bộ nhớ nên chỉ đúng khi chạy một instance (Render hiện chạy một); nhiều instance thì chuyển sang bảng DB.
const CODE_TTL_MS = Number(process.env.OAUTH_CODE_TTL_MS || 60 * 1000);
const MAX_CODES = 5000;
const codes = createCache('auth.oauthCodes', { max: MAX_CODES, ttlMs: CODE_TTL_MS });

function createOAuthCode(token) {
    // Đầy (bị spam) thì cache bỏ mã hết hạn rồi mã cũ nhất, bộ nhớ không phình ra.
    const code = crypto.randomBytes(32).toString('base64url');
    codes.set(code, token);
    return code;
}

// Lấy ra là xóa: mỗi mã chỉ dùng được một lần.
function consumeOAuthCode(code) {
    if (typeof code !== 'string' || !code) return null;
    const token = codes.get(code);
    if (token === undefined) return null;
    codes.delete(code);
    return token;
}

module.exports = { createOAuthCode, consumeOAuthCode };
