const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../../config/jwt");
const db = require("../../config/db");
const { ensureProfileCompletedColumn } = require("../../shared/utils/profileCompletion");
const { ensureInvitationSchema, markExpiredInvitations, normalizeEmail } = require("../invitations/invitation.service");
const { invalidateAccountCache } = require("../../middleware/authMiddleware");
const { beginCapacityTransaction } = require("../invitations/invitationGate.service");
const { linkProvider, getFreshAccount, resolveSocialLogin } = require("./socialAuth.accounts");
const { buildSocialUser } = require("./socialAuth.session");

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
  const secret = getJwtSecret();
  const decoded = jwt.verify(String(token || ""), secret);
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
  };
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

async function createSocialPasswordHash() {
  const randomPassword = crypto.randomBytes(32).toString("hex");
  return bcrypt.hash(randomPassword, 10);
}

async function attachSocialProviderToAccount(connection, { accountId, token }) {
  if (!token) return null;
  await ensureSocialAuthSchema();
  const social = verifySocialRegistrationToken(token);
  await linkProvider(connection, {
    accountId,
    provider: social.provider,
    providerId: social.providerId,
    email: social.email,
    avatarUrl: social.avatarUrl,
  });
  return social;
}

async function handleSocialLogin({ provider, providerId, email, fullName, avatarUrl }) {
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

  const connection = await db.getConnection();

  try {
    await beginCapacityTransaction(connection);

    const result = await resolveSocialLogin(connection, {
      provider: normalizedProvider, providerId: normalizedProviderId, email: normalizedEmail, fullName, avatarUrl,
    });
    await connection.commit();
    // Đăng nhập có thể vừa nhận lời mời (đổi trạng thái, vai trò): bỏ trạng thái tài khoản đang nhớ đệm.
    if (result.token) invalidateAccountCache(result.user.id);
    return result;
  } catch (error) {
    try { await connection.rollback(); } catch (_) {}
    throw error;
  } finally {
    connection.release();
  }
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
  getAuthenticatedUser,
  handleSocialLogin,
  verifySocialRegistrationToken,
};

// Dùng bởi scripts/migrate.js để chạy trước các bước chỉnh schema.
module.exports.ensureSocialAuthSchema = ensureSocialAuthSchema;
