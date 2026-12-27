const { verifyJwt } = require("../../config/jwt");
const db = require("../../config/db");
const { ensureProfileCompletedColumn } = require("../../shared/utils/profileCompletion");
const { ensureInvitationSchema, markExpiredInvitations, normalizeEmail } = require("../invitations/invitation.service");
const { invalidateAccountCache } = require("../../middleware/authMiddleware");
const { runInvitationTransaction, invitationStatus } = require("../invitations/invitationGate.service");
const { linkProvider, getFreshAccount, resolveSocialLogin } = require("./socialAuth.accounts");
const { buildSocialUser } = require("./socialAuth.session");
const { isProviderEmailVerified, notifyPasswordVoided } = require("./socialLinkSafety");

let ensuredSocialAuthSchema = false;

function normalizeProvider(value) {
  const provider = String(value || "").trim().toLowerCase();
  if (provider !== "google" && provider !== "facebook") return "";
  return provider;
}

function getFrontendUrl() {
  return String(
    process.env.FRONTEND_URL ||
    process.env.PUBLIC_APP_URL ||
    process.env.INVITE_FRONTEND_URL ||
    "http://localhost:5173"
  ).replace(/\/$/, "");
}

function verifySocialRegistrationToken(token) {
  const decoded = verifyJwt(String(token || ""));
  if (decoded?.type !== "social_registration") {
    const error = new Error("Token đăng ký mạng xã hội không hợp lệ.");
    error.code = "INVALID_SOCIAL_REGISTRATION_TOKEN";
    throw error;
  }

  const provider = normalizeProvider(decoded.provider);
  const providerId = String(decoded.providerId || "").trim();
  const email = normalizeEmail(decoded.email);
  if (!provider || !providerId || !email) {
    const error = new Error("Token đăng ký mạng xã hội thiếu thông tin.");
    error.code = "INVALID_SOCIAL_REGISTRATION_TOKEN";
    throw error;
  }

  return {
    provider,
    providerId,
    email,
    fullName: String(decoded.fullName || "").trim(),
    avatarUrl: String(decoded.avatarUrl || "").trim(),
    invite: decoded.invite || null,
    invitationId: decoded.invitationId,
  };
}

// Gợi ý trên trang đăng ký chỉ thuộc link ban đầu. Không thay bằng một lời mời khác cùng email.
async function currentRegistrationInvite({ invitationId, email, invite }) {
  if (!invitationId || !invite) return null;
  try {
    const [rows] = await db.query(
      "SELECT email, clan_id, role, generation, status, accepted_at, expires_at FROM invitations WHERE id = ?",
      [invitationId]
    );
    const row = rows[0];
    if (!row || normalizeEmail(row.email) !== email || invitationStatus(row) !== "pending") return null;
    if (row.clan_id !== invite.clan_id || row.role !== invite.role || row.generation !== invite.generation) return null;
    return invite;
  } catch (error) {
    // Không lấy được gợi ý vẫn cho điền hồ sơ bằng phiên đăng ký hợp lệ.
    console.error("read social invitation error:", error.code);
    return null;
  }
}

async function ensureSocialAuthSchema() {
  if (ensuredSocialAuthSchema) return;

  await ensureProfileCompletedColumn();
  await ensureInvitationSchema();

  await db.query(`
    CREATE TABLE IF NOT EXISTS user_auth_providers (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      provider VARCHAR(32) NOT NULL,
      provider_id VARCHAR(191) NOT NULL,
      provider_email VARCHAR(255) NULL,
      avatar_url TEXT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_user_auth_provider_identity (provider, provider_id),
      KEY idx_user_auth_provider_user (user_id),
      KEY idx_user_auth_provider_email (provider_email),
      CONSTRAINT fk_user_auth_provider_account
        FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  ensuredSocialAuthSchema = true;
}

async function attachSocialProviderToAccount(connection, { accountId, token }) {
  if (!token) return null;
  await ensureSocialAuthSchema();
  const social = verifySocialRegistrationToken(token);
  try {
    // Phiên đăng ký có thể còn hạn sau khi lượt đăng nhập khác đã gắn nhà cung cấp.
    await linkProvider(connection, {
      accountId,
      provider: social.provider,
      providerId: social.providerId,
      email: social.email,
      avatarUrl: social.avatarUrl,
    }, { insertOnly: true });
  } catch (error) {
    if (error.code !== "ER_DUP_ENTRY") throw error;
    throw Object.assign(new Error("Tài khoản mạng xã hội đã được liên kết."), { code: "SOCIAL_LINK_CONFLICT" });
  }
  return social;
}

async function handleSocialLogin({ provider, providerId, email, emailVerified, fullName, avatarUrl }) {
  const normalizedProvider = normalizeProvider(provider);
  const normalizedEmail = normalizeEmail(email);
  const normalizedProviderId = String(providerId || "").trim();

  if (!normalizedProvider || !normalizedProviderId) {
    const error = new Error("Nhà cung cấp đăng nhập không hợp lệ.");
    error.code = "INVALID_PROVIDER";
    throw error;
  }
  if (!normalizedEmail) {
    const error = new Error("Không lấy được email từ tài khoản mạng xã hội.");
    error.code = "SOCIAL_EMAIL_REQUIRED";
    throw error;
  }

  await ensureSocialAuthSchema();
  await markExpiredInvitations();

  const profile = {
    provider: normalizedProvider, providerId: normalizedProviderId, email: normalizedEmail, fullName, avatarUrl,
    emailVerified: emailVerified === true,
  };
  // Link hết hạn trong lúc ghi liên kết: hoàn tác trước khi đọc lại tài khoản và tìm link
  // thay thế một lần. Nếu link thay thế cũng quá hạn, đăng nhập theo trạng thái tài khoản.
  const login = options => runInvitationTransaction(
    connection => resolveSocialLogin(connection, profile, options)
  );
  let result = await login();
  if (result.refused?.status === 410) result = await login();
  if (result.refused?.status === 410) result = await login({ skipInvitation: true });
  // Đã hoàn tác cả kích hoạt và mật khẩu. Chỉ đăng nhập lại theo liên kết vừa được ghi.
  if (result.refused?.code === "SOCIAL_LINK_CONFLICT") result = await login({ requireLinked: true });

  if (result.refused?.body?.code === "AMBIGUOUS_ACCOUNT_EMAIL") {
    const { code, message } = result.refused.body;
    return { accountDisabled: true, code, message };
  }
  if (result.token) invalidateAccountCache(result.user.id);
  if (result.passwordVoided) await notifyPasswordVoided(result.user.id, normalizedProvider);
  return result;
}

async function getAuthenticatedUser(accountId) {
  await ensureSocialAuthSchema();
  const account = await getFreshAccount(db, accountId);
  if (!account) return null;
  return buildSocialUser(account);
}

function buildOAuthRedirectUrl({ code, error, message, socialRegistrationToken, mode, accountPending }) {
  if (accountPending) return new URL("/waiting", getFrontendUrl()).toString();
  const url = new URL("/auth/callback", getFrontendUrl());
  // Không đặt JWT lên URL: truyền mã dùng một lần, frontend đổi lấy token qua POST /api/auth/oauth/exchange.
  if (code) url.searchParams.set("code", code);
  if (error) url.searchParams.set("error", error);
  if (message) url.searchParams.set("message", message);
  if (mode) url.searchParams.set("mode", mode);
  if (socialRegistrationToken) url.searchParams.set("social_token", socialRegistrationToken);
  return url.toString();
}

module.exports = {
  attachSocialProviderToAccount,
  buildOAuthRedirectUrl,
  currentRegistrationInvite,
  getAuthenticatedUser,
  handleSocialLogin,
  isProviderEmailVerified,
  verifySocialRegistrationToken,
};

// Dùng bởi scripts/migrate.js để chạy trước các bước chỉnh schema.
module.exports.ensureSocialAuthSchema = ensureSocialAuthSchema;
