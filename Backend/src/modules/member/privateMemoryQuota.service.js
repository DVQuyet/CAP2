// Hạn mức tệp đính kèm của kỷ niệm riêng tư, tính theo tài khoản (quyết định 26/12): không ai khác đọc được các tệp này
// nên phải có trần, nếu không hệ thống thành chỗ lưu ảnh miễn phí. Mức dùng tính bằng truy vấn trên bảng sẵn có.
const repository = require('./memberMemory.repository');
const { extractMediaIdFromUrl } = require('../../shared/utils/media');
const { discardUnusedUpload } = require('../media/unusedUpload');

const MB = 1024 * 1024;
const QUOTA_CODE = 'PRIVATE_MEMORY_QUOTA';

const positive = (value, fallback) => (Number(value) >= 1 ? Math.floor(Number(value)) : fallback);

// Đọc mỗi lần gọi để đổi biến môi trường rồi khởi động lại là có hiệu lực, và test đặt được mức riêng.
function readQuota(env = process.env) {
    return {
        maxFiles: positive(env.PRIVATE_MEMORY_MAX_FILES, 10),
        maxBytes: positive(env.PRIVATE_MEMORY_MAX_MB, 20) * MB,
    };
}

const publicLimits = ({ maxFiles, maxBytes }) => ({ max_files: maxFiles, max_bytes: maxBytes });

async function getQuotaUsage(accountId, executor = undefined) {
    const used = await repository.privateAttachmentUsage(accountId, executor);
    return { used_files: used.files, used_bytes: used.bytes, ...publicLimits(readQuota()) };
}

// Thêm một tệp vào phần riêng tư của tài khoản. Trả null khi còn chỗ, hoặc mức dùng hiện tại khi vượt.
// URL trỏ vào /api/media/:id cũng tính theo dung lượng thật của tệp đó.
async function quotaExceededBy(accountId, { mediaId, mediaUrl }, executor = undefined) {
    const fileId = mediaId || extractMediaIdFromUrl(mediaUrl);
    if (!fileId && !mediaUrl) return null;
    const quota = await getQuotaUsage(accountId, executor);
    const added = fileId ? await repository.mediaFileSize(fileId, executor) : 0;
    const fits = quota.used_files + 1 <= quota.max_files && quota.used_bytes + added <= quota.max_bytes;
    return fits ? null : quota;
}

class PrivateQuotaError extends Error {
    constructor(quota) {
        super(QUOTA_CODE);
        this.quota = quota;
    }
}

// beforeWrite cho createMemory/updateMemory: kiểm hạn mức trong chính transaction ghi, sau khi khóa dòng tài khoản.
// Kiểm ngoài transaction thì hai yêu cầu cùng lúc cùng thấy "còn chỗ" và cùng ghi. Không có tệp thì không cần khóa.
const quotaGuard = (accountId, attachment) => async (connection) => {
    if (!attachment.mediaId && !attachment.mediaUrl) return;
    await repository.lockAccount(connection, accountId);
    const exceeded = await quotaExceededBy(accountId, attachment, connection);
    if (exceeded) throw new PrivateQuotaError(exceeded);
};

// Tạo kỷ niệm bị từ chối vì hạn mức: tệp tải lên trước đó cho kỷ niệm này không còn ai dùng, bỏ luôn.
async function rejectCreateForQuota(res, error, accountId, { mediaId, mediaUrl }) {
    await discardUnusedUpload(accountId, mediaId || extractMediaIdFromUrl(mediaUrl));
    return quotaResponse(res, error.quota);
}

function quotaResponse(res, quota) {
    const megabytes = Math.round(quota.max_bytes / MB);
    return res.status(409).json({
        success: false,
        code: QUOTA_CODE,
        message: `Kỷ niệm riêng tư đã hết chỗ lưu tệp (tối đa ${quota.max_files} tệp, ${megabytes} MB). Hãy xóa bớt tệp cũ hoặc chọn chế độ khác.`,
        quota,
    });
}

module.exports = {
    QUOTA_CODE, readQuota, publicLimits, getQuotaUsage, quotaExceededBy, quotaResponse,
    PrivateQuotaError, quotaGuard, rejectCreateForQuota,
};
