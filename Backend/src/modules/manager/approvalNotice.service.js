// Báo kết quả duyệt cho người gửi: lưu vào thông báo (người đang ngoại tuyến vẫn thấy khi đăng nhập lại) và phát realtime.
// Chỉ gọi sau khi kết quả duyệt đã ghi. Lỗi một kênh không chặn kênh kia và không làm hỏng thao tác duyệt.
const { createNotification } = require('./common.service');
const { getClanManagerAccounts } = require('./managerClan.service');
const { tryDelivery } = require('./notification.service');

const LINKS = { user: '/user/dashboard', post: '/user/submissions', memory: '/user/time-capsule', profile: '/user/profile', calendar: '/user/calendar' };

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

// Chỉ báo cho quản lý của dòng họ: thành viên không được biết ai đang có gì chờ duyệt.
async function emitPendingChange(realtime, clanId, type, action, id) {
    const managers = await tryDelivery('danh sách quản lý', () => getClanManagerAccounts(clanId));
    const payload = { type, action, id: Number(id), clanId, at: new Date().toISOString() };
    for (const accountId of managers || []) {
        await tryDelivery('thay đổi chờ duyệt qua socket', () => realtime.emitToAccount(accountId, 'pending_approval_changed', payload));
    }
}

const POST_TITLES = { approved: 'Bài viết đã được duyệt', rejected: 'Bài viết bị từ chối' };

// Sau khi bài viết đổi trạng thái: màn chờ duyệt và bảng tin tải lại, tác giả nhận thông báo. post: { id, clan_id, author_account_id }.
async function announcePostResult(realtime, post, status, { actor, message }) {
    await emitPendingChange(realtime, post.clan_id, 'post', status, post.id);
    if (status === 'approved') {
        realtime.emitToClan(post.clan_id, 'post_feed_updated', {
            action: 'post_approved',
            post_id: Number(post.id),
            clan_id: post.clan_id,
            actor_account_id: actor?.id || actor?.account_id || null,
            updated_at: new Date().toISOString(),
        });
    }
    await notifyApprovalResult(realtime, post.author_account_id, {
        title: POST_TITLES[status], message, relatedType: 'post', relatedId: post.id,
    });
}

module.exports = { ACCOUNT_REJECTED, announcePostResult, emitPendingChange, notifyApprovalResult };
