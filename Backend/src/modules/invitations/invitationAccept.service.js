// Nhận lời mời: đặt mật khẩu, tạo hoặc kích hoạt tài khoản, gắn dòng họ. Trả { status, body } để controller gửi về.
const bcrypt = require("bcryptjs");
const db = require("../../config/db");
const { updatePasswordHash } = require("../../shared/utils/passwordChange");
const { weakPasswordBody } = require("../../shared/validation/passwordPolicy");
const {
  ensureInvitationSchema, hashInviteToken, markExpiredInvitations, normalizeEmail, roleToId,
} = require("./invitation.service");
const { beginCapacityTransaction, checkInvitedAccount } = require("./invitationGate.service");
const { buildAuthUser, signAuthToken } = require("./invitation.session");

const refuse = (status, message) => ({ status, body: { success: false, message } });

function checkInvitation(invitation) {
  if (!invitation) return refuse(404, "Lời mời không hợp lệ.");
  if (invitation.status === "accepted" || invitation.accepted_at) return refuse(409, "Loi moi da duoc su dung.");
  if (invitation.status === "revoked") return refuse(409, "Loi moi da bi thu hoi.");
  if (new Date(invitation.expires_at).getTime() <= Date.now() || invitation.status === "expired") {
    return refuse(410, "Loi moi da het han.");
  }
  return null;
}

// Trả về tài khoản sau khi ghi: { accountId, personId }.
async function saveAccount(connection, { existing, email, hashedPassword, roleId }) {
  if (existing) {
    const personId = existing.person_id || null;
    // Mật khẩu mới thì phiên và mã xem ảnh cấp trước đó hết hiệu lực, như khi đổi mật khẩu.
    await updatePasswordHash(connection, existing.id, hashedPassword);
    await connection.query(
      "UPDATE accounts SET role_id = ?, status = 'active', profile_completed = ? WHERE id = ?",
      [roleId, personId ? 1 : 0, existing.id]
    );
    return { accountId: existing.id, personId };
  }
  const [created] = await connection.query(
    `INSERT INTO accounts (email, password, person_id, role_id, status, profile_completed)
     VALUES (?, ?, NULL, ?, 'active', 0)`,
    [email, hashedPassword, roleId]
  );
  return { accountId: created.insertId, personId: null };
}

async function linkClan(connection, accountId, clanId, personId) {
  if (!clanId) return;
  try {
    await connection.query(
      `INSERT INTO account_clans (account_id, clan_id, person_id, status)
       VALUES (?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE clan_id = VALUES(clan_id), person_id = VALUES(person_id), status = 'active'`,
      [accountId, clanId, personId]
    );
  } catch (membershipError) {
    if (membershipError?.code !== "ER_BAD_NULL_ERROR") throw membershipError;
  }
}

async function loadSessionAccount(connection, accountId, invitation) {
  const [rows] = await connection.query(
    `SELECT a.id, a.email, a.person_id, a.role_id, a.status, a.profile_completed, p.display_name
     FROM accounts a
     LEFT JOIN people p ON p.id = a.person_id
     WHERE a.id = ?
     LIMIT 1`,
    [accountId]
  );
  return { ...rows[0], invite_clan_id: invitation.clan_id || null, invite_generation: invitation.generation || null };
}

// Chạy trong transaction. Trả { refused } hoặc { account } để cấp phiên sau khi commit.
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

  const [accountRows] = await connection.query(
    "SELECT id, email, person_id, role_id, status, profile_completed FROM accounts WHERE LOWER(TRIM(email)) = ? LIMIT 1 FOR UPDATE",
    [email]
  );
  const existing = accountRows[0] || null;
  if (String(existing?.status) === "active" && Number(existing.profile_completed) === 1) {
    return { refused: refuse(409, "Email nay da co tai khoan. Vui long dang nhap.") };
  }
  const refused = await checkInvitedAccount(connection, invitation, existing);
  if (refused) return { refused };

  const roleId = roleToId(invitation.role);
  const { accountId, personId } = await saveAccount(connection, { existing, email, hashedPassword, roleId });
  await linkClan(connection, accountId, invitation.clan_id, personId);
  await connection.query(
    "UPDATE invitations SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = ?",
    [invitation.id]
  );
  return { account: await loadSessionAccount(connection, accountId, invitation) };
}

async function acceptInvitation(body) {
  await ensureInvitationSchema();
  await markExpiredInvitations();

  const token = String(body?.token || "").trim();
  const password = String(body?.password || "");
  if (!token) return refuse(400, "Thieu token loi moi.");
  const weakPassword = weakPasswordBody(password);
  if (weakPassword) return { status: 400, body: weakPassword };
  if (password !== String(body?.confirm_password || "")) return refuse(400, "Mat khau xac nhan khong khop.");

  const connection = await db.getConnection();
  try {
    await beginCapacityTransaction(connection);
    const { refused, account } = await acceptLocked(connection, token, password);
    if (refused) {
      await connection.rollback();
      return refused;
    }
    await connection.commit();
    return {
      status: 200,
      body: {
        success: true,
        message: "Da chap nhan loi moi.",
        token: signAuthToken(account),
        user: buildAuthUser(account),
        next: Number(account.profile_completed) === 1 ? null : "/complete-profile",
      },
    };
  } catch (error) {
    try { await connection.rollback(); } catch (_) { /* kết nối đã đứt */ }
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { acceptInvitation };
