// Vì sao một tài khoản đăng nhập đúng mà vẫn không được vào. Chỉ gọi SAU khi mật khẩu (hoặc Google/Facebook) đã đúng:
// người lạ không được biết email nào có tài khoản, càng không được biết lý do từ chối.
const db = require('../../config/db');
const { ACCOUNT_REJECTED } = require('../manager/approvalNotice.service');

// Lý do quản lý đã ghi khi từ chối; null nếu không ghi hoặc lần từ chối cũ chưa lưu thông báo.
async function findRejectionReason(accountId, connection = db) {
    const [rows] = await connection.query(
        'SELECT message FROM notifications WHERE receiver_account_id = ? AND type = ? AND title = ? ORDER BY id DESC LIMIT 1',
        [accountId, ACCOUNT_REJECTED.type, ACCOUNT_REJECTED.title]
    ).catch((error) => {
        if (['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(error?.code)) return [[]];
        throw error;
    });
    const reason = String(rows[0]?.message || '').trim();
    return reason && reason !== ACCOUNT_REJECTED.defaultMessage ? reason : null;
}

const rejectedMessage = (reason) => (reason
    ? `Tài khoản của bạn đã bị từ chối. Lý do: ${reason.replace(/\.$/, '')}. Vui lòng liên hệ trưởng họ hoặc quản trị viên.`
    : 'Tài khoản của bạn đã bị từ chối đăng nhập. Vui lòng liên hệ quản trị viên.');

// Trả thân phản hồi 403, hoặc null nếu được đăng nhập.
async function loginBlock(user) {
    const [archived] = await db.query('SELECT id FROM archived_members WHERE account_id = ? LIMIT 1', [user.id]);
    if (archived.length) return { success: false, message: 'Tài khoản của bạn đã bị khóa, vui lòng liên hệ với manager.' };
    if (user.status === 'pending') return { success: false, message: 'Tài khoản của bạn đang chờ quản trị viên phê duyệt.' };
    if (user.status !== 'rejected') return null;
    const reason = await findRejectionReason(user.id);
    return { success: false, message: rejectedMessage(reason), ...(reason ? { rejection_reason: reason } : {}) };
}

module.exports = { findRejectionReason, loginBlock, rejectedMessage };
