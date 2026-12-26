// Bộ đếm giới hạn lượt gọi theo cửa sổ cố định, lưu ở platform/cache (một tiến trình, không Redis).
// Bộ đếm mất khi máy chủ khởi động lại; kẻ tấn công không tự gây khởi động lại được nên chấp nhận.
//
// count:
//   'all'       mọi lượt gọi đều tính (mặc định).
//   'failures'  chỉ lượt bị từ chối (4xx) mới tính. Lượt gọi được giữ chỗ ngay khi vào và trả lại khi
//               phản hồi không phải 4xx, nên gửi song song nhiều lượt cũng không vượt được hạn mức.
//               failureStatuses: [401] thì chỉ các mã đó mới tính, lỗi 4xx khác được trả lại lượt.
// resetOnSuccess: phản hồi 2xx xóa luôn bộ đếm của khóa đó (đăng nhập đúng thì quên các lần gõ sai).
const { createCache } = require('../platform/cache');
const { clientKey } = require('./clientAddress');

const MAX_BUCKETS = Number(process.env.AUTH_RATE_LIMIT_MAX_BUCKETS || 10000);
const MAX_KEY_LENGTH = 320;
const DEFAULT_MESSAGE = 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau {minutes} phút.';

const limiters = new Set();

function rejectionBody(name, message, retryAfterSec) {
    const minutes = Math.max(1, Math.ceil(retryAfterSec / 60));
    return {
        success: false,
        code: 'AUTH_RATE_LIMITED',
        limiter: name,
        retryAfterSec,
        message: message.replace('{minutes}', String(minutes)),
    };
}

function createRateLimit(options) {
    const { name, windowMs, max, keyGenerator = clientKey, count = 'all', resetOnSuccess = false } = options;
    const isFailure = (status) => (options.failureStatuses ? options.failureStatuses.includes(status) : status >= 400 && status < 500);
    const message = options.message || DEFAULT_MESSAGE;
    const buckets = createCache(`rateLimit.${name}`, { max: MAX_BUCKETS });

    const readBucket = (key) => {
        const bucket = buckets.get(key);
        return bucket && bucket.resetAt > Date.now() ? bucket : null;
    };
    const writeBucket = (key, bucket) => buckets.set(key, bucket, { ttlMs: Math.max(1, bucket.resetAt - Date.now()) });
    const release = (key) => {
        const bucket = readBucket(key);
        if (!bucket) return;
        bucket.count = Math.max(0, bucket.count - 1);
        writeBucket(key, bucket);
    };

    function authRateLimit(req, res, next) {
        const rawKey = keyGenerator(req);
        if (rawKey === null || rawKey === undefined || rawKey === '') return next(); // không có khóa (vd thiếu email): bỏ qua lớp này
        const key = String(rawKey).slice(0, MAX_KEY_LENGTH);
        const bucket = readBucket(key) || { count: 0, resetAt: Date.now() + windowMs };

        if (bucket.count >= max) {
            const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - Date.now()) / 1000));
            res.set('Retry-After', String(retryAfterSec));
            return res.status(429).json(rejectionBody(name, message, retryAfterSec));
        }

        bucket.count += 1;
        writeBucket(key, bucket);

        if ((count === 'failures' || resetOnSuccess) && typeof res.once === 'function') {
            res.once('finish', () => {
                const status = Number(res.statusCode) || 0;
                if (resetOnSuccess && status >= 200 && status < 300) buckets.delete(key);
                else if (count === 'failures' && !isFailure(status)) release(key);
            });
        }
        return next();
    }

    authRateLimit.limiterName = name;
    authRateLimit.reset = (key) => buckets.delete(String(key).slice(0, MAX_KEY_LENGTH));
    authRateLimit.clear = () => buckets.clear();
    limiters.add(authRateLimit);
    return authRateLimit;
}

// Chỉ dùng trong test: xóa mọi bộ đếm.
function clearAllRateLimits() {
    for (const limiter of limiters) limiter.clear();
}

module.exports = { createRateLimit, clearAllRateLimits };
