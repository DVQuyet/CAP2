// Tạo lời mời vào dòng họ và gửi thư. Trả { status, body } để controller gửi về.
const db = require("../../config/db");
const { isSmtpConfigured } = require("../../shared/utils/email");
const { getManagerClanId, assertClanExists } = require("../manager/managerClan.service");
const { MEMBER, isManager, isRoleId } = require("../../config/permissions");
const {
  createRawInviteToken, hashInviteToken, isValidEmail,
  markExpiredInvitations, normalizeEmail, revokePendingInvitations, roleToId, roleToName,
} = require("./invitation.service");
const { runInvitationTransaction, invitationStatus, checkExpiry, ambiguousAccountEmail } = require("./invitationGate.service");
const { findClan } = require("../manager/member.repository");
const { makeInviteLink, sendInviteEmail } = require("./invitationMail.service");

const INVITE_TTL_HOURS = Number(process.env.INVITE_TTL_HOURS || 72);
const refuse = (status, message) => ({ status, body: { success: false, message } });

function normalizeInviteGeneration(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const generation = Number(raw);
  return Number.isInteger(generation) && generation > 0 ? generation : undefined;
}

async function resolveInviteClanId(user, requestedClanId) {
  if (isManager(user)) return getManagerClanId(user.id || user.account_id);

  const clanId = Number(requestedClanId);
  if (!Number.isFinite(clanId) || clanId <= 0) return null;
  return (await assertClanExists(clanId)) ? clanId : null;
}

async function readInvite(user, body) {
  const email = normalizeEmail(body?.email);
  const role = roleToName(body?.role);
  const generation = normalizeInviteGeneration(body?.generation);

  if (!isValidEmail(email)) return { refused: refuse(400, "Email không hợp lệ.") };
  if (generation === undefined) return { refused: refuse(400, "Đời gia phả không hợp lệ.") };
  if (isManager(user) && !isRoleId(roleToId(role), MEMBER)) {
    return { refused: refuse(403, "Quản lý chỉ được mời thành viên.") };
  }
  const clanId = await resolveInviteClanId(user, body?.clan_id);
  if (!clanId) return { refused: refuse(400, "Không xác định được dòng họ để gửi lời mời.") };

  return { invite: { email, role, generation, clanId, invitedBy: user?.id || user?.account_id || null } };
}

// Thu hồi lời mời cũ và tạo lời mời mới cùng thành công hoặc cùng không. Khóa dòng họ để hai lượt mời cùng lúc
// không để lại hai lời mời còn hiệu lực.
async function saveInvitation(invite, tokenHash) {
  return runInvitationTransaction(async connection => {
    const [clans] = await findClan(connection, invite.clanId);
    if (!clans.length) {
      return { refused: refuse(400, "Dòng họ không tồn tại.") };
    }
    // Cả khóa họ và việc thu hồi mã cũ đều có thể phải đợi lượt nhận trước.
    // Đọc sau cả hai bước. Nếu từ chối, transaction hoàn tác cả việc thu hồi.
    await revokePendingInvitations(connection, invite.email, invite.clanId);
    const [accounts] = await connection.query(
      "SELECT status FROM accounts WHERE LOWER(TRIM(email)) = ? LIMIT 2", [invite.email]
    );
    if (accounts.length > 1) return { refused: ambiguousAccountEmail() };
    if (accounts[0]?.status === "active") {
      return { refused: refuse(409, "Email này đã có tài khoản đang hoạt động.") };
    }
    return insertInvitation(connection, invite, tokenHash);
  });
}

async function insertInvitation(connection, { email, role, generation, clanId, invitedBy }, tokenHash) {
  const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);
  const [result] = await connection.query(
    `INSERT INTO invitations
      (email, token_hash, invited_by_account_id, clan_id, role, generation, status, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [email, tokenHash, invitedBy, clanId, role, generation, expiresAt]
  );
  if (result.affectedRows !== 1 || !result.insertId) {
    throw Object.assign(new Error("Failed to create invitation"), { code: "INVITATION_CREATE_WRITE_FAILED" });
  }
  return { id: result.insertId, expiresAt };
}

// Trong lúc chờ SMTP, lời mời có thể hết hạn hoặc đã được nhận qua Google.
async function revokeUndelivered(id) {
  try {
    const { closed } = await runInvitationTransaction(async connection => {
      // Lấy giờ sau khi chờ lượt nhận/mời lại. Chỉ đóng chính mã gửi lỗi.
      const [rows] = await connection.query(
        "SELECT expires_at FROM invitations WHERE id = ? AND status = 'pending' AND accepted_at IS NULL FOR UPDATE",
        [id]
      );
      if (!rows.length) return { closed: false };
      const status = checkExpiry(rows[0]) ? "expired" : "revoked";
      const [result] = await connection.query(
        "UPDATE invitations SET status = ? WHERE id = ? AND status = 'pending' AND accepted_at IS NULL",
        [status, id]
      );
      if (result.affectedRows !== 1) {
        throw Object.assign(new Error("Failed to revoke undelivered invitation"), { code: "INVITATION_REVOKE_WRITE_FAILED" });
      }
      return { closed: true };
    });
    return closed
      ? "Chưa gửi được thư mời. Đường dẫn này không còn hiệu lực. Vui lòng kiểm tra địa chỉ email và thử lại."
      : "Chưa gửi được thư mời. Vui lòng kiểm tra trạng thái lời mời trước khi gửi lại.";
  } catch (error) {
    console.error("revoke undelivered invitation error:", error);
    return "Chưa gửi được thư mời. Lời mời có thể vẫn còn hiệu lực. Vui lòng kiểm tra trạng thái trước khi gửi lại.";
  }
}

// Lần mời tiếp theo có thể hoàn tất trước khi nhận xác nhận COMMIT hoặc SMTP.
async function statusAfterDelivery(id) {
  try {
    const [rows] = await db.query(
      "SELECT status, accepted_at, expires_at FROM invitations WHERE id = ?", [id]
    );
    return rows.length ? invitationStatus(rows[0]) : null;
  } catch (error) {
    console.error("read created invitation error:", error);
    return null;
  }
}

const statusMessages = {
  accepted: "Lời mời đã được sử dụng.",
  revoked: "Lời mời đã bị thu hồi.",
  expired: "Lời mời đã hết hạn.",
};

function deliveryMessage(sent, status) {
  if (status === "pending") {
    return sent ? "Đã gửi email mời." : "Đã tạo lời mời. Hệ thống chưa cấu hình gửi email nên trả về đường dẫn mời.";
  }
  const detail = statusMessages[status] || "Vui lòng kiểm tra lại trạng thái lời mời.";
  return sent ? `Đã gửi email mời. ${detail}` : detail;
}

async function createInvitation(user, body) {
  await markExpiredInvitations();

  const { refused, invite } = await readInvite(user, body);
  if (refused) return refused;

  const rawToken = createRawInviteToken();
  const { id, expiresAt, refused: conflict } = await saveInvitation(invite, hashInviteToken(rawToken));
  if (conflict) return conflict;
  const inviteLink = makeInviteLink(rawToken);
  let mail;
  try {
    mail = await sendInviteEmail({ to: invite.email, inviteLink, expiresAt });
  } catch (error) {
    console.error("send invite email error:", error);
    const message = await revokeUndelivered(id);
    return {
      status: 502,
      body: {
        success: false,
        code: "INVITE_EMAIL_FAILED",
        message,
      },
    };
  }

  const { email, role, generation, clanId } = invite;
  const status = await statusAfterDelivery(id);
  return {
    status: 201,
    body: {
      success: true,
      message: deliveryMessage(mail.sent, status),
      invitation: { id, email, clan_id: clanId, role, generation, status, expires_at: expiresAt },
      invite_link: !mail.sent && status === "pending" ? inviteLink : undefined,
      smtp_configured: isSmtpConfigured(),
    },
  };
}

module.exports = { createInvitation };
