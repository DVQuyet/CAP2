// Báo kết quả duyệt cho người gửi: lưu vào thông báo (người đang ngoại tuyến vẫn thấy khi đăng nhập lại) và phát realtime.
// Chỉ gọi sau khi kết quả duyệt đã ghi. Lỗi một kênh không chặn kênh kia và không làm hỏng thao tác duyệt.
const { createNotification } = require('./common.service');
const { tryDelivery } = require('./notification.service');

const LINKS = { user: '/user/dashboard', post: '/user/submissions', memory: '/user/time-capsule', profile: '/user/profile' };

// Tài khoản bị từ chối không vào được trang thông báo, nên màn đăng nhập đọc lại lý do từ dòng này (auth/loginBlock.service.js).
const ACCOUNT_REJECTED = { type: 'approval_result', title: 'Tài khoản bị từ chối', defaultMessage: 'Tài khoản của bạn đã bị trưởng họ từ chối.' };

async function notifyApprovalResult(realtime, receiverId, { relatedType, relatedId, title, message }) {
    const accountId = Number(receiverId);
    if (!accountId) return;
    const notice = { type: 'approval_result', title, message, link_url: LINKS[relatedType] };
    const id = await tryDelivery('thông báo kết quả duyệt', () => createNotification({ accountId, ...notice }));
    await tryDelivery('kết quả duyệt qua socket', () => realtime.emitToAccount(accountId, 'new_notification', {
        ...(id == null ? {} : { id }),
        ...notice,
        is_read: 0,
        created_at: new Date().toISOString(),
        relatedType,
        relatedId: Number(relatedId),
    }));
}

module.exports = { ACCOUNT_REJECTED, notifyApprovalResult };
