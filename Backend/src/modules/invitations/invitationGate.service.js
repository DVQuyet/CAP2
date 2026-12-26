// Điều kiện để một lời mời kích hoạt được tài khoản đã có sẵn. Gọi trong transaction nhận lời mời.

// Trả null nếu được, hoặc { status, body } nêu lý do.
async function checkInvitedAccount(connection, invitation, account) {
  if (!account.person_id || !invitation.clan_id) return null;
  const [people] = await connection.query("SELECT clan_id FROM people WHERE id = ? LIMIT 1", [account.person_id]);
  const clanId = people[0]?.clan_id;
  // Quyền xem/sửa đi theo dòng họ của hồ sơ, không theo lời mời: họ khác mời thì không được mở khóa tài khoản
  // đang chờ duyệt hoặc đã bị từ chối ở họ này.
  if (clanId == null || Number(clanId) === Number(invitation.clan_id)) return null;
  return {
    status: 409,
    body: {
      success: false,
      code: "ACCOUNT_IN_OTHER_CLAN",
      message: "Email này đã có hồ sơ ở dòng họ khác. Hãy nhờ quản trị viên chuyển dòng họ trước khi nhận lời mời.",
    },
  };
}

module.exports = { checkInvitedAccount };
