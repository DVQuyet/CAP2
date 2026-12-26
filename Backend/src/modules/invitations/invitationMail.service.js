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
  const subject = "Loi moi tham gia he thong Gia pha Viet";
  const text = [
    "Ban duoc moi tham gia he thong CAP2/Gia pha Viet.",
    "Vui long bam vao lien ket sau de hoan tat dang ky:",
    inviteLink,
    `Lien ket co thoi han den ${expiresText}.`,
  ].join("\n");
  const html = `
    <p>Ban duoc moi tham gia he thong <strong>CAP2/Gia pha Viet</strong>.</p>
    <p>Vui long bam vao lien ket sau de hoan tat dang ky:</p>
    <p><a href="${inviteLink}">${inviteLink}</a></p>
    <p>Lien ket co thoi han den <strong>${expiresText}</strong>.</p>
  `;

  if (!email.isSmtpConfigured()) {
    return { sent: false, skipped: true };
  }

  await email.sendMail({ to, subject, text, html });
  return { sent: true, skipped: false };
}

module.exports = { makeInviteLink, sendInviteEmail };
