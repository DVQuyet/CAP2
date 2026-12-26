// Duyệt sự kiện chung của dòng họ (quyết định 26/12/2026): thành viên thường vẫn tạo được sự kiện cho cả họ,
// nhưng trưởng họ/quản lý phải duyệt thì mới hiện cho mọi người. Hàm thuần, không đụng DB.
//
// Cách lưu: sự kiện chờ duyệt hoặc bị từ chối nằm trong DB với visibility = 'personal'. Nhờ vậy mọi chỗ đang đọc lịch
// (trang lịch, nhắc lịch, thông báo, trợ lý, AI soạn bài) tự coi nó là lịch riêng của người tạo, không phải sửa từng truy vấn.
// Duyệt xong mới đổi thành 'global'. Lịch cũ không có approval_status được coi là đã duyệt.
const { can } = require('../../config/permissions');

const APPROVED = 'approved';
const PENDING = 'pending';
const REJECTED = 'rejected';

const approvalStatusOf = (row) => row?.approval_status || APPROVED;
const isPendingApproval = (row) => approvalStatusOf(row) === PENDING;

// Phạm vi mà sự kiện đang xin: sự kiện chờ duyệt lưu là 'personal' nhưng thực chất đang xin 'global'.
const requestedScopeOf = (row) => (isPendingApproval(row) ? 'global' : row?.visibility);

// Phạm vi người dùng chọn -> giá trị ghi vào DB.
// Quản lý/quản trị tạo sự kiện chung: hiện ngay. Thành viên thường: chờ duyệt. Lịch cá nhân: không cần duyệt.
const resolveScope = (user, requested) => {
  if (requested !== 'global') return { visibility: 'personal', approval_status: APPROVED };
  if (can(user, 'clan.manage')) return { visibility: 'global', approval_status: APPROVED };
  return { visibility: 'personal', approval_status: PENDING };
};

module.exports = { APPROVED, PENDING, REJECTED, approvalStatusOf, isPendingApproval, requestedScopeOf, resolveScope };
