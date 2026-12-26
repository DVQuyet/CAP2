// Gắn tài khoản với một dòng họ (mỗi hồ sơ người một dòng). created_at là lúc vào dòng họ đó: đổi sang họ khác thì đặt lại,
// vì thông báo có từ trước lúc này không còn hiện (member/memberNotification.scope.js).
// alreadyMember: người này vốn ở dòng họ, chỉ thiếu dòng liên kết; khi đó tính từ lúc có tài khoản.
function linkAccountClan(connection, { accountId, clanId, personId, alreadyMember = false }) {
    return connection.query(
        `INSERT INTO account_clans (account_id, clan_id, person_id, status, created_at)
         VALUES (?, ?, ?, 'active', COALESCE((SELECT a.created_at FROM accounts a WHERE a.id = ?), CURRENT_TIMESTAMP))
         ON DUPLICATE KEY UPDATE
           created_at = CASE WHEN clan_id = VALUES(clan_id) THEN created_at ELSE CURRENT_TIMESTAMP END,
           clan_id = VALUES(clan_id), person_id = VALUES(person_id), status = 'active'`,
        [accountId, clanId, personId, alreadyMember ? accountId : null]
    );
}

module.exports = { linkAccountClan };
