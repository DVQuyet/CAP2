// Nhận lời mời: đặt mật khẩu, tạo hoặc kích hoạt tài khoản, gắn dòng họ. Trả { status, body } để controller gửi về.
const bcrypt = require("bcryptjs");
const { linkAccountClan } = require("../../shared/utils/accountClans");
const { updatePasswordHash } = require("../../shared/utils/passwordChange");
const { weakPasswordBody } = require("../../shared/validation/passwordPolicy");
const {
  assertActivatedAccount, hashInviteToken, markExpiredInvitations, normalizeEmail, recordAcceptance, roleToId,
} = require("./invitation.service");
const {
  runInvitationTransaction, checkExpiry, checkInvitedAccount, lockAccountsByEmail, hasNewEmailConflict, ambiguousAccountEmail,
} = require("./invitationGate.service");
const { buildAuthUser, signAuthToken } = require("./invitation.session");

const refuse = (status, message, code) => ({ status, body: { success: false, message, ...(code ? { code } : {}) } });

function checkInvitation(invitation) {
  if (!invitation) return refuse(404, "Lời mời không hợp lệ.", "INVITATION_INVALID");
  if (invitation.status === "accepted" || invitation.accepted_at) return { ...refuse(409, "Lời mời đã được sử dụng."), used: true };
  if (invitation.status === "revoked") return refuse(409, "Lời mời đã bị thu hồi.");
  return checkExpiry(invitation);
}

// Trả về { accountId, personId } hoặc { refused } khi có lượt khác vừa tạo tài khoản.
async function saveAccount(connection, { existing, email, hashedPassword, roleId }) {
  if (existing) {
    const personId = existing.person_id || null;
    // Mật khẩu mới thì phiên và mã xem ảnh cấp trước đó hết hiệu lực, như khi đổi mật khẩu.
    await updatePasswordHash(connection, existing.id, hashedPassword, { requireWrite: true });
    await connection.query(
      "UPDATE accounts SET role_id = ?, status = 'active', profile_completed = ? WHERE id = ?",
      [roleId, personId ? 1 : 0, existing.id]
    );
    return { accountId: existing.id, personId };
  }
  try {
    const [created] = await connection.query(
      `INSERT INTO accounts (email, password, person_id, role_id, status, profile_completed)
       VALUES (?, ?, NULL, ?, 'active', 0)`,
      [email, hashedPassword, roleId]
    );
    // Không dùng id trả về khi INSERT không tạo tài khoản.
    if (created.affectedRows !== 1 || !created.insertId) {
      throw Object.assign(new Error("Không tạo được tài khoản nhận lời mời."), { code: "INVITATION_ACCOUNT_CREATE_FAILED" });
    }
    return { accountId: created.insertId, personId: null };
  } catch (error) {
    // READ COMMITTED không khóa email chưa tồn tại. Không tự đổi mật khẩu của tài khoản vừa xuất hiện.
    if (error.code !== "ER_DUP_ENTRY") throw error;
    return { refused: refuse(409, "Email này vừa được đăng ký. Vui lòng kiểm tra tài khoản trước khi thử lại.") };
  }
}

async function linkClan(connection, accountId, clanId, personId) {
  if (!clanId) return;
  try {
    await linkAccountClan(connection, { accountId, clanId, personId });
  } catch (membershipError) {
    if (personId || membershipError?.code !== "ER_BAD_NULL_ERROR") throw membershipError;
  }
}

async function loadSessionAccount(connection, accountId, invitation) {
  const [rows] = await connection.query(
    `SELECT a.id, a.email, a.person_id, a.role_id, a.status, a.profile_completed, p.display_name, p.clan_id AS person_clan_id
     FROM accounts a
     LEFT JOIN people p ON p.id = a.person_id
     WHERE a.id = ?
     LIMIT 1`,
    [accountId]
  );
  return { ...rows[0], invite_clan_id: invitation.clan_id || null, invite_generation: invitation.generation || null };
}

// Chạy trong transaction. Trả { refused } hoặc { account } để chuẩn bị phiên trước khi commit.
async function acceptLocked(connection, token, password) {
  const [inviteRows] = await connection.query(
    `SELECT *
     FROM invitations
     WHERE token_hash = ?
     LIMIT 1
     FOR UPDATE`,
    [hashInviteToken(token)]
  );
  const invitation = inviteRows[0];
  const invalid = checkInvitation(invitation);
  if (invalid) return { refused: invalid };

  const email = normalizeEmail(invitation.email);
  const weakPassword = weakPasswordBody(password, { email });
  if (weakPassword) return { refused: { status: 400, body: weakPassword } };
  const hashedPassword = await bcrypt.hash(password, 10);

  const accountRows = await lockAccountsByEmail(connection, email);
  if (accountRows.length > 1) return { refused: checkExpiry(invitation) || ambiguousAccountEmail() };
  const existing = accountRows[0] || null;
  const refused = await checkInvitedAccount(connection, invitation, existing);
  if (refused) return { refused };

  const roleId = roleToId(invitation.role);
  const saved = await saveAccount(connection, { existing, email, hashedPassword, roleId });
  if (saved.refused) return saved;
  const { accountId, personId } = saved;
  await linkClan(connection, accountId, invitation.clan_id, personId);
  // Ghi tài khoản hoặc liên kết họ có thể chờ khóa đến quá hạn. Hoàn tác cả mật khẩu vừa đổi.
  const expired = checkExpiry(invitation);
  if (expired) return { refused: expired };
  await recordAcceptance(connection, invitation);
  const account = await loadSessionAccount(connection, accountId, invitation);
  assertActivatedAccount(account, roleId);
  if (await hasNewEmailConflict(connection, existing, email)) return { refused: ambiguousAccountEmail() };
  // Thu hồi mã trùng và đối chiếu email cũ cũng có thể chờ khóa.
  const lateExpiry = checkExpiry(invitation);
  return lateExpiry ? { refused: lateExpiry } : { account };
}

async function acceptInvitation(body) {
  await markExpiredInvitations();

  const token = String(body?.token || "").trim();
  const password = String(body?.password || "");
  if (!token) return refuse(400, "Thiếu mã lời mời.");
  const weakPassword = weakPasswordBody(password);
  if (weakPassword) return { status: 400, body: weakPassword };
  if (password !== String(body?.confirm_password || "")) return refuse(400, "Mật khẩu xác nhận không khớp.");

  const result = await runInvitationTransaction(async connection => {
    const { refused, account } = await acceptLocked(connection, token, password);
    if (refused) return { refused };
    // Nếu ký phiên lỗi, vẫn có thể hoàn tác và nhận lại bằng cùng mã.
    return {
      status: 200,
      treeClanId: account.person_clan_id,
      body: {
        success: true,
        message: "Đã chấp nhận lời mời.",
        token: signAuthToken(account),
        user: buildAuthUser(account),
        next: Number(account.profile_completed) === 1 ? null : "/complete-profile",
      },
    };
  });
  return result.refused || result;
}

module.exports = { acceptInvitation, checkInvitation };
