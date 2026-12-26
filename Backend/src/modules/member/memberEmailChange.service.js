// Đổi email đăng nhập của chính mình. Email là khóa của "quên mật khẩu" và của đăng nhập Google/Facebook, nên ai chỉ
// mượn được một phiên đang mở không được đổi: phải nhập đúng mật khẩu hiện tại. Đổi xong thì các phiên khác bị thu hồi.
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../../config/jwt");
const { getRoleName } = require("../../config/roles");
const { isPlainEmail } = require("../../middleware/plainEmail");
const { isValidEmail } = require("../invitations/invitation.service");
const { createNotification } = require("../../shared/utils/notifications");
const { invalidateAccountCache } = require("../../middleware/authMiddleware");
const repo = require("./memberEmailChange.repository");

// Không dùng 401: frontend coi mọi 401 có token là phiên hết hạn và đăng xuất.
const refuse = (code, message) => ({ status: 400, body: { success: false, code, message } });

// Trả null khi được đổi, ngược lại { status, body }. So mật khẩu trước khi tra email trùng,
// để người chưa qua bước mật khẩu không dò được email nào đã có tài khoản.
async function checkEmailChange(accountId, nextEmail, currentPassword) {
  if (!isPlainEmail(nextEmail) || !isValidEmail(nextEmail)) {
    return refuse("EMAIL_INVALID", "Email không hợp lệ. Email chỉ gồm chữ không dấu, số và các ký tự như . _ - @");
  }
  const password = typeof currentPassword === "string" ? currentPassword : "";
  if (password === "") {
    return refuse("CURRENT_PASSWORD_REQUIRED", "Vui lòng nhập mật khẩu hiện tại để đổi email.");
  }
  const hash = await repo.findPasswordHash(accountId);
  if (hash === null) return { status: 404, body: { success: false, message: "Không tìm thấy tài khoản" } };
  // Tài khoản chỉ đăng nhập bằng Google/Facebook mang mã băm của một chuỗi ngẫu nhiên: không mật khẩu nào khớp,
  // nên phải đặt mật khẩu qua "Quên mật khẩu" (chứng minh giữ hộp thư) rồi mới đổi được email.
  const match = await bcrypt.compare(password, hash).catch(() => false);
  if (!match) {
    return refuse(
      "CURRENT_PASSWORD_INCORRECT",
      'Mật khẩu hiện tại không đúng. Nếu bạn chỉ đăng nhập bằng Google/Facebook, hãy dùng "Quên mật khẩu" để đặt mật khẩu trước.'
    );
  }
  if (await repo.isEmailTaken(nextEmail, accountId)) {
    return { status: 400, body: { success: false, message: "Email đã được tài khoản khác sử dụng" } };
  }
  return null;
}

// Gọi sau khi transaction đã commit. Token cũ đã bị thu hồi; trả token mới để phiên đang đổi email không bị đăng xuất.
async function finishEmailChange(user, oldEmail, newEmail) {
  invalidateAccountCache(user.id);
  try {
    await createNotification({
      accountId: user.id,
      type: "security",
      title: "Email đăng nhập đã được đổi",
      message: `Email đăng nhập đổi từ ${oldEmail} sang ${newEmail}. Các thiết bị khác đã bị đăng xuất. `
        + "Nếu không phải bạn, hãy đổi mật khẩu ngay và báo quản lý dòng họ.",
    });
  } catch (error) {
    console.error("finishEmailChange notify error:", error.message);
  }
  const roleName = user.role_name || getRoleName(user.role_id);
  return jwt.sign(
    {
      id: user.id,
      account_id: user.id,
      person_id: user.person_id,
      role_id: user.role_id,
      role_name: roleName,
      role: roleName,
      email: newEmail,
      profile_completed: Number(user.profile_completed || 0),
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || "24h" }
  );
}

module.exports = { checkEmailChange, finishEmailChange, setLoginEmail: repo.setLoginEmail };
