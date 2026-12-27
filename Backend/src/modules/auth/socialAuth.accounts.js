const { ADMIN, ROLE_IDS, isRoleId } = require('../../config/permissions');
const { signSocialToken, buildSocialUser, socialRegistration } = require("./socialAuth.session");
const { findRejectionReason, rejectedMessage } = require("./loginBlock.service");
const {
  checkExpiry, checkInvitedAccount, lockAccountsByEmail, hasNewEmailConflict, ambiguousAccountEmail,
} = require("../invitations/invitationGate.service");
const { assertActivatedAccount, linkInvitedAccount, recordAcceptance, INCOMPLETE_DEADLINE_SQL } = require("../invitations/invitation.service");
const { unverifiedEmailResult, voidPassword } = require("./socialLinkSafety");

function roleToId(role) {
  const normalized = String(role || "member").trim().toLowerCase();
  if (normalized === "admin" || normalized === "1") return 1;
  if (normalized === "manager" || normalized === "editor" || normalized === "2") return 2;
  return 3;
}

async function latestPendingInvitation(connection, email, excludeId = null) {
  const params = [email, new Date()];
  if (excludeId != null) params.push(excludeId);
  const [rows] = await connection.query(
    `SELECT *
     FROM invitations
     WHERE LOWER(TRIM(email)) = ?
       AND status = 'pending' AND accepted_at IS NULL
       AND expires_at > ? AND NOT ${INCOMPLETE_DEADLINE_SQL}
       ${excludeId == null ? "" : "AND id <> ?"}
     ORDER BY id DESC
     LIMIT 1
     FOR UPDATE`,
    params
  );
  return rows[0];
}

async function findPendingInvitation(connection, email) {
  let invitation = await latestPendingInvitation(connection, email);
  // Mốc giờ truyền cho SQL có trước lúc chờ khóa. Tìm lại với giờ mới để
  // không bỏ sót link còn hạn nếu link mới nhất vừa hết hạn trong lúc chờ.
  if (invitation && checkExpiry(invitation)) {
    // Ngày lỗi vẫn có thể qua bộ lọc SQL. Không chọn lại chính mã lỗi.
    invitation = await latestPendingInvitation(connection, email, invitation.id);
  }
  return invitation && !checkExpiry(invitation) ? invitation : null;
}

async function eligibleInvitation(connection, account, email, invitation) {
  if (!invitation) return null;
  const refused = await checkInvitedAccount(connection, invitation, account);
  if (!refused) return invitation;
  // Chỉ tìm lại một lần khi link vừa hết hạn trong lúc chờ hồ sơ hoặc dòng họ.
  // Link thay thế vẫn phải qua toàn bộ kiểm tra tài khoản và sức chứa.
  if (refused.status !== 410) return null;
  const next = await latestPendingInvitation(connection, email);
  if (!next || await checkInvitedAccount(connection, next, account)) return null;
  return next;
}

async function linkProvider(connection, { accountId, provider, providerId, email, avatarUrl }, { insertOnly = true } = {}) {
  const update = insertOnly ? "" : `ON DUPLICATE KEY UPDATE
       provider_email = VALUES(provider_email),
       avatar_url = VALUES(avatar_url),
       updated_at = CURRENT_TIMESTAMP`;
  const [result] = await connection.query(
    `INSERT INTO user_auth_providers
       (user_id, provider, provider_id, provider_email, avatar_url)
     VALUES (?, ?, ?, ?, ?)
     ${update}`,
    [accountId, provider, providerId, email, avatarUrl || null]
  );
  return result;
}

async function isArchivedAccount(connection, accountId) {
  try {
    const [rows] = await connection.query(
      "SELECT id FROM archived_members WHERE account_id = ? LIMIT 1",
      [accountId]
    );
    return rows.length > 0;
  } catch (error) {
    if (error?.code === "ER_NO_SUCH_TABLE") return false;
    throw error;
  }
}

async function acceptInvitationForAccount(connection, { account, invitation, roleId }) {
  // Như luồng đặt mật khẩu, tài khoản cũ có thể mang cờ mặc định 1 dù chưa có hồ sơ.
  const profileCompleted = account.person_id ? 1 : 0;

  await connection.query(
    `UPDATE accounts
     SET role_id = ?, status = 'active', profile_completed = ?
     WHERE id = ?`,
    [roleId, profileCompleted, account.id]
  );

  if (invitation.clan_id) {
    try {
      await linkInvitedAccount(connection, {
        accountId: account.id, clanId: invitation.clan_id, personId: account.person_id || null,
      });
    } catch (error) {
      if (error?.code !== "ER_NO_SUCH_TABLE" && (account.person_id || error?.code !== "ER_BAD_NULL_ERROR")) throw error;
    }
  }

  const expired = checkExpiry(invitation);
  if (expired) return { refused: expired };
  await recordAcceptance(connection, invitation);
}

async function getFreshAccount(connection, accountId, extra = {}) {
  const [rows] = await connection.query(
    `SELECT a.id, a.email, a.person_id, a.role_id, a.status, a.profile_completed,
       p.display_name, p.avatar_url, p.clan_id AS person_clan_id, ac.clan_id
     FROM accounts a
     LEFT JOIN people p ON p.id = a.person_id
     LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
     WHERE a.id = ?
     ORDER BY ac.id ASC
     LIMIT 1`,
    [accountId]
  );

  if (!rows.length) return null;
  return { ...rows[0], ...extra };
}

async function lockProvider(connection, { provider, providerId }) {
  const [providers] = await connection.query(
    `SELECT uap.user_id FROM user_auth_providers uap
     WHERE uap.provider = ? AND uap.provider_id = ? LIMIT 1 FOR UPDATE`, [provider, providerId]
  );
  return providers[0];
}

async function lockLinkedAccount(connection, linked) {
  const [accounts] = await connection.query(
    `SELECT id, email, person_id, role_id, status, profile_completed FROM accounts
     WHERE id = ? LIMIT 1 FOR UPDATE`,
    [linked.user_id]
  );
  return accounts[0];
}

async function resolveSocialLogin(connection, profile, { skipInvitation = false, requireLinked = false } = {}) {
  const { email } = profile;
  let linked = await lockProvider(connection, profile);
  if (requireLinked && !linked) throw new Error("Không tìm thấy liên kết OAuth sau khi trùng khóa.");
  // Khóa mã trước tài khoản như lượt nhận bằng mật khẩu, vì lượt đó có thể vừa tạo tài khoản.
  let invitation = linked || skipInvitation ? null : await findPendingInvitation(connection, email);
  const matches = linked ? [] : await lockAccountsByEmail(connection, email);
  let account = linked ? await lockLinkedAccount(connection, linked) : matches[0];
  if (!linked) {
    // Lượt khác có thể đã gắn Google trong lúc chờ khóa. Khi đó dùng liên kết đã ghi,
    // không nhận thêm lời mời theo email hoặc vô hiệu mật khẩu lần nữa.
    linked = await lockProvider(connection, profile);
    if (linked) {
      invitation = null;
      if (account?.id !== linked.user_id) account = await lockLinkedAccount(connection, linked);
    }
  }
  if (linked && !account) throw new Error("Tài khoản liên kết OAuth không tồn tại.");
  if (!account) {
    const current = invitation && checkExpiry(invitation) ? await findPendingInvitation(connection, email) : invitation;
    return socialRegistration(profile, current);
  }
  // Chưa liên kết thì tài khoản được tìm theo email: chỉ nhận khi nhà cung cấp báo email đã xác minh.
  if (!linked && profile.emailVerified !== true) return unverifiedEmailResult();
  if (!linked && matches.length > 1) return { refused: ambiguousAccountEmail() };

  if (await isArchivedAccount(connection, account.id)) {
    return {
      accountDisabled: true,
      code: "ACCOUNT_ARCHIVED",
      message: "Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.",
    };
  }

  // Chỉ xét trạng thái chờ duyệt sau khi xử lý lời mời còn hiệu lực. Lời mời không áp được thì giữ nguyên trạng thái.
  const extra = {};
  const accepting = await eligibleInvitation(connection, account, email, invitation);
  let roleId;
  if (accepting) {
    roleId = isRoleId(account.role_id, ADMIN) ? ROLE_IDS[ADMIN] : roleToId(accepting.role);
    const failure = await acceptInvitationForAccount(connection, { account, invitation: accepting, roleId });
    if (failure) return failure;
    extra.invite_clan_id = accepting.clan_id || null;
    extra.invite_generation = accepting.generation || null;
  }
  const fresh = await getFreshAccount(connection, account.id, extra);
  if (accepting) assertActivatedAccount(fresh, roleId);
  if (fresh.status === "pending") return { accountPending: true };
  if (fresh.status !== "active") {
    return {
      accountDisabled: true,
      code: "ACCOUNT_BLOCKED",
      message: fresh.status === "rejected"
        ? rejectedMessage(await findRejectionReason(account.id, connection))
        : "Tài khoản của bạn đã bị khóa hoặc bị từ chối.",
    };
  }
  // Lần đầu gắn: vô hiệu mật khẩu cũ và thu hồi token cũ trước, token mới ký sau mốc thu hồi.
  if (!linked) await voidPassword(connection, account.id, { requireWrite: Boolean(accepting) });
  try {
    // Hai email khác nhau có thể khóa hai tài khoản khác nhau. Khi gắn lần đầu,
    // khóa duy nhất của nhà cung cấp quyết định lượt thắng, không chuyển liên kết.
    const result = await linkProvider(connection, { ...profile, accountId: account.id }, { insertOnly: !linked });
    // Nhận lời mời luôn là lần gắn đầu tiên, cần đúng một hàng mới trước khi cấp phiên.
    if (accepting && result.affectedRows !== 1) {
      throw Object.assign(new Error("Không ghi được liên kết đăng nhập."), { code: "INVITATION_PROVIDER_WRITE_FAILED" });
    }
  } catch (error) {
    if (linked || error.code !== "ER_DUP_ENTRY") throw error;
    return { refused: { code: "SOCIAL_LINK_CONFLICT" } };
  }
  if (!linked && await hasNewEmailConflict(connection, account, email)) return { refused: ambiguousAccountEmail() };
  // Gắn nhà cung cấp có thể chờ khóa. Hoàn tác trước khi tìm mã thay thế.
  const expired = accepting && checkExpiry(accepting);
  if (expired) return { refused: expired };
  return {
    token: signSocialToken(fresh),
    user: buildSocialUser(fresh),
    ...(!linked && { passwordVoided: true }),
    ...(accepting && { treeClanId: fresh.person_clan_id }),
  };
}

module.exports = {
  linkProvider,
  getFreshAccount,
  resolveSocialLogin,
};
