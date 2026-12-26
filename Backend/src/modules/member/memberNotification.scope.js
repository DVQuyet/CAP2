// Thông báo của một tài khoản: gửi theo tài khoản, hoặc (dữ liệu cũ) chỉ theo hồ sơ người.
// Chuyển họ rồi thì thông báo có từ trước lúc vào họ hiện tại không còn hiện: nội dung và đường dẫn thuộc họ cũ.
function notificationScope(accountId, context) {
  const joinedAt = context?.clan_joined_at || null;
  return {
    where: `(receiver_account_id = ? OR (receiver_account_id IS NULL AND receiver_person_id = ?))${
      joinedAt ? ' AND created_at >= ?' : ''}`,
    params: [accountId, context?.person_id || 0, ...(joinedAt ? [joinedAt] : [])],
  };
}

module.exports = { notificationScope };
