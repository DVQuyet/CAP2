// Đường dẫn và thư gửi người được mời.
const email = require("../../shared/utils/email");
const { timeZone } = require("../../shared/utils/vietnamDate");

const DEFAULT_INVITE_FRONTEND_URL = "https://cap-2-seven.vercel.app";

function getFrontendBaseUrl() {
  const configuredUrl =
    process.env.INVITE_FRONTEND_URL ||
    process.env.PUBLIC_APP_URL ||
    "";
  const baseUrl = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configuredUrl)
    ? DEFAULT_INVITE_FRONTEND_URL
    : configuredUrl || DEFAULT_INVITE_FRONTEND_URL;

  return String(baseUrl).replace(/\/$/, "");
}

function makeInviteLink(token) {
  return `${getFrontendBaseUrl()}/invite/accept?token=${encodeURIComponent(token)}`;
}

async function sendInviteEmail({ to, inviteLink, expiresAt }) {
  const expiresText = new Date(expiresAt).toLocaleString("vi-VN", { timeZone });
  const subject = "Lời mời tham gia hệ thống Gia Phả Việt";
  const text = [
    "Bạn được mời tham gia hệ thống Gia Phả Việt.",
    "Vui lòng bấm vào liên kết sau để hoàn tất đăng ký:",
    inviteLink,
    `Liên kết có thời hạn đến ${expiresText}.`,
  ].join("\n");
  const html = `
    <p>Bạn được mời tham gia hệ thống <strong>Gia Phả Việt</strong>.</p>
    <p>Vui lòng bấm vào liên kết sau để hoàn tất đăng ký:</p>
    <p><a href="${inviteLink}">${inviteLink}</a></p>
    <p>Liên kết có thời hạn đến <strong>${expiresText}</strong>.</p>
  `;

  if (!email.isSmtpConfigured()) {
    return { sent: false, skipped: true };
  }

  await email.sendMail({ to, subject, text, html });
  return { sent: true, skipped: false };
}

module.exports = { makeInviteLink, sendInviteEmail };
