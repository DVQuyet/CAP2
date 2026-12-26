// Giới hạn lượt gọi các endpoint xác thực và endpoint dễ bị lạm dụng (gửi email, tạo đơn, tải file).
// Mỗi mục dưới đây là một hoặc nhiều lớp chạy nối tiếp; route nhận cả mảng: router.post(path, loginRateLimit, ...).
// Lõi đếm ở rateLimitCore.js, khóa theo địa chỉ ở clientAddress.js.
const { createRateLimit } = require('./rateLimitCore');
const { clientKey } = require('./clientAddress');
const { requirePlainEmail } = require('./plainEmail');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const envNumber = (name, fallback) => {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
};

const DEFAULT_WINDOW_MS = envNumber('AUTH_RATE_LIMIT_WINDOW_MS', 15 * MINUTE);
const DEFAULT_MAX = envNumber('AUTH_RATE_LIMIT_MAX', 20);

// Giữ chữ ký cũ cho nơi khác đang dùng (ai.routes): mặc định 20 lượt / 15 phút theo địa chỉ.
function createAuthRateLimit({ name, windowMs = DEFAULT_WINDOW_MS, max = DEFAULT_MAX, keyGenerator = null, ...rest }) {
    return createRateLimit({ name, windowMs, max, keyGenerator: keyGenerator || clientKey, ...rest });
}

// Theo tài khoản đã đăng nhập (đặt sau verifyToken); chưa có req.user thì rơi về theo địa chỉ.
const byAccount = (req) => (req.user?.id || req.user?.account_id ? `u${req.user.id || req.user.account_id}` : clientKey(req));

// Theo email gửi lên, kể cả email không có tài khoản: phản hồi giống nhau nên không lộ email nào tồn tại.
// Gập giống cách DB so email (utf8mb4_unicode_ci bỏ qua dấu và ký tự ẩn) để các biến thể của một email chung một bộ đếm.
// Còn ký tự ngoài ASCII sau khi gập (vd ß) thì dồn chung một khóa: không đoán được DB coi nó bằng email nào.
const emailKey = (value) => {
    const email = String(value ?? '').normalize('NFKD').replace(/[\p{M}\p{C}\p{Z}]/gu, '').toLowerCase();
    if (!email) return null;
    return /^[\x21-\x7e]+$/.test(email) ? `e:${email}` : 'e:*';
};
const byEmail = (req) => emailKey(req.body?.email);

const LOCKED_MESSAGE = 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau {minutes} phút hoặc dùng "Quên mật khẩu".';
const RESET_CAP_MESSAGE = 'Bạn đã yêu cầu mã quá nhiều lần cho email này. Vui lòng thử lại sau {minutes} phút.';

// Đăng nhập: chỉ lượt sai mới tính, theo địa chỉ và theo email (đổi IP vẫn không dò tiếp được một tài khoản).
// Lớp thứ ba chặn việc gọi dồn dập kể cả khi đúng mật khẩu (mỗi lượt tốn một lần bcrypt).
const loginFailuresByEmail = createRateLimit({
    name: 'login-account',
    windowMs: DEFAULT_WINDOW_MS,
    max: envNumber('LOGIN_ACCOUNT_FAILURE_MAX', 10),
    keyGenerator: byEmail,
    count: 'failures',
    resetOnSuccess: true,
    message: LOCKED_MESSAGE,
});
const loginRateLimit = [
    createRateLimit({ name: 'login-burst', windowMs: DEFAULT_WINDOW_MS, max: envNumber('LOGIN_BURST_MAX', 100) }),
    createRateLimit({ name: 'login', windowMs: DEFAULT_WINDOW_MS, max: DEFAULT_MAX, count: 'failures', message: LOCKED_MESSAGE }),
    loginFailuresByEmail,
];

// Quên mật khẩu: ngoài hạn mức theo địa chỉ còn trần theo email, để đổi IP cũng không dội thư vào một hộp thư
// và không xin mã mới liên tục để đoán (mỗi mã chỉ được sai 5 lần).
const forgotPasswordRateLimit = [
    createRateLimit({ name: 'forgot-password', windowMs: DEFAULT_WINDOW_MS, max: 5 }),
    createRateLimit({
        name: 'forgot-password-account-hour',
        windowMs: HOUR,
        max: envNumber('FORGOT_PASSWORD_ACCOUNT_HOURLY_MAX', 5),
        keyGenerator: byEmail,
        message: RESET_CAP_MESSAGE,
    }),
    createRateLimit({
        name: 'forgot-password-account-day',
        windowMs: 24 * HOUR,
        max: envNumber('FORGOT_PASSWORD_ACCOUNT_DAILY_MAX', 10),
        keyGenerator: byEmail,
        message: RESET_CAP_MESSAGE,
    }),
    requirePlainEmail,
];

// Đặt lại mật khẩu xong thì bỏ khóa đăng nhập của email đó (chủ tài khoản vào lại được ngay).
function clearLoginFailures(email) {
    const key = emailKey(email);
    if (key) loginFailuresByEmail.reset(key);
}

// Chặn dò mật khẩu hiện tại bằng một token bị lộ. Lưu hồ sơ chỉ tính lượt khi có gửi mật khẩu hiện tại (đổi email), chung bộ đếm.
const passwordChangeRateLimit = createRateLimit({
    name: 'password-change',
    windowMs: envNumber('PASSWORD_CHANGE_RATE_LIMIT_WINDOW_MS', 15 * MINUTE),
    max: envNumber('PASSWORD_CHANGE_RATE_LIMIT_MAX', 10),
    keyGenerator: byAccount,
});
const emailChangeRateLimit = (req, res, next) => (req.body?.current_password ? passwordChangeRateLimit(req, res, next) : next());

module.exports = {
    createAuthRateLimit,
    clearLoginFailures,
    loginRateLimit,
    registerRateLimit: [createRateLimit({ name: 'register', windowMs: HOUR, max: 10 }), requirePlainEmail],
    forgotPasswordRateLimit,
    resetPasswordRateLimit: [createRateLimit({ name: 'reset-password', windowMs: DEFAULT_WINDOW_MS, max: 10 }), requirePlainEmail],
    oauthExchangeRateLimit: createRateLimit({ name: 'oauth-exchange', windowMs: DEFAULT_WINDOW_MS, max: 30 }),
    passwordChangeRateLimit, emailChangeRateLimit, byAccount,
    // Upload ảnh/video/ghi âm đều vào MySQL LONGBLOB nên cần chặn spam làm phình DB.
    uploadRateLimit: createRateLimit({
        name: 'upload',
        windowMs: envNumber('UPLOAD_RATE_LIMIT_WINDOW_MS', 10 * MINUTE),
        max: envNumber('UPLOAD_RATE_LIMIT_MAX', 60),
        keyGenerator: byAccount,
    }),
    // Endpoint không cần đăng nhập: chặn dò token lời mời.
    invitationVerifyRateLimit: createRateLimit({
        name: 'invitation-verify',
        windowMs: DEFAULT_WINDOW_MS,
        max: envNumber('INVITATION_VERIFY_RATE_LIMIT_MAX', 30),
    }),
    // Nhận lời mời không cần đăng nhập và mỗi lượt tốn một lần bcrypt.
    invitationAcceptRateLimit: createRateLimit({ name: 'invitation-accept', windowMs: DEFAULT_WINDOW_MS, max: 10 }),
    // Gửi lời mời = gửi email tới địa chỉ bất kỳ: giới hạn theo tài khoản người gửi.
    invitationCreateRateLimit: createRateLimit({
        name: 'invitation-create',
        windowMs: HOUR,
        max: envNumber('INVITATION_CREATE_RATE_LIMIT_MAX', 30),
        keyGenerator: byAccount,
    }),
    // Tạo đơn thanh toán sinh bản ghi chờ: giới hạn theo tài khoản.
    paymentCreateRateLimit: createRateLimit({ name: 'payment-create', windowMs: 10 * MINUTE, max: 10, keyGenerator: byAccount }),
    // Tạo nội dung: chặn một tài khoản đăng dồn dập làm đầy bảng tin và thông báo của cả họ. Bài viết và kỷ niệm chung hạn mức.
    contentCreateRateLimit: createRateLimit({
        name: 'content-create',
        windowMs: 10 * MINUTE,
        max: envNumber('CONTENT_CREATE_RATE_LIMIT_MAX', 30),
        keyGenerator: byAccount,
    }),
    commentCreateRateLimit: createRateLimit({
        name: 'comment-create',
        windowMs: 5 * MINUTE,
        max: envNumber('COMMENT_CREATE_RATE_LIMIT_MAX', 60),
        keyGenerator: byAccount,
    }),
    chatSendRateLimit: createRateLimit({
        name: 'chat-send',
        windowMs: 5 * MINUTE,
        max: envNumber('CHAT_SEND_RATE_LIMIT_MAX', 120),
        keyGenerator: byAccount,
    }),
    // Webhook thanh toán: chỉ tính lượt sai khóa bí mật (401). Giao dịch thật không khớp đơn trả 400/404, không được tính,
    // nếu không cổng thanh toán sẽ bị chặn và đơn đã trả tiền không được ghi nhận.
    paymentWebhookRateLimit: createRateLimit({
        name: 'payment-webhook', windowMs: DEFAULT_WINDOW_MS, max: 30, count: 'failures', failureStatuses: [401],
    }),
};
