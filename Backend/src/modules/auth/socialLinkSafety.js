// Gắn Google/Facebook vào tài khoản có sẵn tìm theo email (soát bảo mật 26/12, mục P2).
// Bảng accounts không có cờ "email đã xác minh": ai cũng đăng ký trước được bằng email của người khác và giữ mật khẩu.
// Vì vậy: (1) chỉ tìm tài khoản theo email khi nhà cung cấp báo email đã xác minh; (2) lần đầu gắn thì coi mật khẩu cũ
// là không tin được, vô hiệu nó và thu hồi mọi token cấp trước đó. Chủ tài khoản đặt lại mật khẩu qua "Quên mật khẩu".
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { updatePasswordHash } = require("../../shared/utils/passwordChange");
const { createNotification } = require("../../shared/utils/notifications");

// Google trả email_verified cho đúng email đang dùng (passport đặt vào emails[0].verified).
// Facebook không có cờ tương đương nên email của Facebook không được dùng để tìm tài khoản có sẵn.
function isProviderEmailVerified(provider, profile) {
  return provider === "google" && profile?.emails?.[0]?.verified === true;
}

// Cùng dạng với kết quả "tài khoản không đăng nhập được" để callback OAuth báo lỗi theo nhánh sẵn có.
const unverifiedEmailResult = () => ({
  accountDisabled: true,
  code: "SOCIAL_EMAIL_UNVERIFIED",
  message: "Email này đã có tài khoản, nhưng nhà cung cấp không xác nhận email thuộc về bạn nên chưa thể liên kết. "
    + "Hãy đăng nhập bằng email và mật khẩu, hoặc bằng Google.",
});

// Mật khẩu thành mã băm của một chuỗi ngẫu nhiên (không mật khẩu nào khớp, đăng nhập vẫn so như thường);
// updatePasswordHash ghi mốc password_changed_at nên verifyToken từ chối mọi token cấp trước đó.
async function voidPassword(connection, accountId, options) {
  const hash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
  await updatePasswordHash(connection, accountId, hash, options);
}

// Gọi sau khi transaction đã commit.
async function notifyPasswordVoided(accountId, provider) {
  try {
    await createNotification({
      accountId,
      type: "security",
      title: "Đã liên kết đăng nhập mạng xã hội",
      message: `Tài khoản vừa được liên kết với ${provider === "google" ? "Google" : "Facebook"} lần đầu. Để an toàn, mật khẩu cũ `
        + 'đã bị vô hiệu và các thiết bị khác đã bị đăng xuất. Muốn đăng nhập bằng mật khẩu, hãy dùng "Quên mật khẩu" để đặt mật khẩu mới.',
    });
  } catch (error) {
    console.error("notifyPasswordVoided error:", error.message);
  }
}

module.exports = { isProviderEmailVerified, unverifiedEmailResult, voidPassword, notifyPasswordVoided };
