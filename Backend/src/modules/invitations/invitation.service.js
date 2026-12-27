const crypto = require("crypto");
const { linkAccountClan } = require("../../shared/utils/accountClans");
const db = require("../../config/db");
const { ensureProfileCompletedColumn } = require("../../shared/utils/profileCompletion");
const { MANAGER, ROLE_IDS } = require('../../config/permissions');

let ensuredInvitationSchema = false;

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ""));
}

function createRawInviteToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashInviteToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

function roleToId(role) {
  const normalized = String(role || "member").trim().toLowerCase();
  if (normalized === "manager" || normalized === "2") return 2;
  return 3;
}

function roleToName(role) {
  return roleToId(role) === ROLE_IDS[MANAGER] ? "manager" : "member";
}

async function ensureInvitationSchema() {
  if (ensuredInvitationSchema) return;

  await ensureProfileCompletedColumn();

  await db.query(`
    CREATE TABLE IF NOT EXISTS invitations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      token_hash CHAR(64) NOT NULL,
      invited_by_account_id BIGINT UNSIGNED NULL,
      clan_id BIGINT UNSIGNED NULL,
      role VARCHAR(30) NOT NULL DEFAULT 'member',
      generation INT NULL,
      status ENUM('pending','accepted','expired','revoked') NOT NULL DEFAULT 'pending',
      expires_at DATETIME NOT NULL,
      accepted_at DATETIME NULL DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_invitations_token_hash (token_hash),
      KEY idx_invitations_email_status (email, status),
      KEY idx_invitations_clan (clan_id),
      KEY idx_invitations_invited_by (invited_by_account_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [columns] = await db.query(`
    SELECT COLUMN_NAME
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'invitations'
      AND COLUMN_NAME = 'generation'
  `);

  if (!columns.length) {
    await db.query("ALTER TABLE invitations ADD COLUMN generation INT NULL AFTER role");
  }

  ensuredInvitationSchema = true;
}

// DATETIME cũ có thể chứa tháng hoặc ngày 00. So sánh với giờ hiện tại
// vẫn coi chúng là tương lai dù ứng dụng không đọc được ngày này.
const INCOMPLETE_DEADLINE_SQL = "(SUBSTR(expires_at, 6, 2) = '00' OR SUBSTR(expires_at, 9, 2) = '00')";

async function linkInvitedAccount(connection, { accountId, clanId, personId }) {
  await linkAccountClan(connection, { accountId, clanId, personId });
  // UPSERT có thể khớp khóa duy nhất person_id của tài khoản khác. Số hàng
  // thay đổi cũng có thể bằng 0 khi liên kết đúng đã tồn tại từ trước.
  const [links] = await connection.query(
    `SELECT account_id FROM account_clans
     WHERE account_id = ? AND clan_id = ? AND status = 'active'
       AND ${personId ? "person_id = ?" : "person_id IS NULL"} LIMIT 1 FOR UPDATE`,
    personId ? [accountId, clanId, personId] : [accountId, clanId]
  );
  if (!links.length) {
    throw Object.assign(new Error("Không gắn được tài khoản với dòng họ."), { code: "INVITATION_LINK_FAILED" });
  }
}

async function revokePendingInvitations(connection, email, clanId) {
  const pending = `LOWER(TRIM(email)) = ? AND (clan_id = ? OR (clan_id IS NULL AND ? IS NULL))
       AND status = 'pending' AND accepted_at IS NULL`;
  const params = [normalizeEmail(email), clanId, clanId];
  // Chờ khóa trước khi lấy giờ xét hạn. Không thể suy ra số mã cần đóng từ UPDATE
  // vì cả không có mã cũ và ghi thiếu đều có thể trả về 0.
  const [previous] = await connection.query(
    `SELECT id FROM invitations WHERE ${pending} FOR UPDATE`, params
  );
  const [result] = await connection.query(
    `UPDATE invitations
     SET status = CASE WHEN expires_at <= ? OR ${INCOMPLETE_DEADLINE_SQL} THEN 'expired' ELSE 'revoked' END
     WHERE ${pending}`,
    [new Date(), ...params]
  );
  if (result.affectedRows !== previous.length) {
    throw Object.assign(new Error("Failed to close pending invitations"), { code: "INVITATION_REVOKE_WRITE_FAILED" });
  }
}

// Trong cùng giao dịch kích hoạt, đóng cả các link trùng còn sót từ trước khi mời lại có khóa.
// Nếu chưa có hồ sơ, một link trùng vẫn có thể đặt lại mật khẩu sau lần nhận đầu tiên.
async function recordAcceptance(connection, invitation) {
  const [result] = await connection.query(
    "UPDATE invitations SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending' AND accepted_at IS NULL",
    [invitation.id]
  );
  if (result.affectedRows !== 1) {
    throw Object.assign(new Error("Failed to record invitation acceptance"), { code: "INVITATION_ACCEPT_WRITE_FAILED" });
  }
  await revokePendingInvitations(connection, invitation.email, invitation.clan_id);
}

// Kiểm tra bản ghi vừa đọc lại trong giao dịch trước khi cấp phiên hoặc trả trạng thái chờ.
function assertActivatedAccount(account, roleId) {
  // Tài khoản thiếu hồ sơ có thể đã active từ trước dù UPDATE bị bỏ qua.
  if (account?.status !== "active" || Number(account.role_id) !== roleId ||
      String(account.profile_completed) !== (account.person_id ? "1" : "0")) {
    throw Object.assign(new Error("Không ghi được trạng thái kích hoạt tài khoản."), { code: "INVITATION_ACTIVATION_FAILED" });
  }
}

async function markExpiredInvitations() {
  await ensureInvitationSchema();
  // expires_at do Node ghi theo giờ của tiến trình: so với giờ của Node, không so NOW() của DB (có thể khác múi giờ).
  await db.query("UPDATE invitations SET status = 'expired' WHERE status = 'pending' AND accepted_at IS NULL AND expires_at <= ?", [new Date()]);
}

module.exports = {
  INCOMPLETE_DEADLINE_SQL,
  createRawInviteToken,
  ensureInvitationSchema,
  hashInviteToken,
  isValidEmail,
  linkInvitedAccount,
  markExpiredInvitations,
  normalizeEmail,
  assertActivatedAccount,
  recordAcceptance,
  revokePendingInvitations,
  roleToId,
  roleToName,
};
