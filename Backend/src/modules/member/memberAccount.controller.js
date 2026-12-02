const db = require("../../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../../config/jwt");
const { invalidateAccountCache } = require("../../middleware/authMiddleware");
const { updatePasswordHash } = require("../../shared/utils/passwordChange");
const { rejectWeakPassword } = require("../../shared/validation/passwordPolicy");
const { disconnectAccountSockets } = require("../../shared/utils/realtime");
const { getRoleName } = require("../../config/roles");
const { getTreeEditSessionForAccount, activateTreeEditSessionForAccount } = require("../../shared/utils/treeEditPermissions");

exports.verifyTreeEditSession = async (req, res) => {
  try {
    const rawKey = String(req.body?.key || req.headers?.["x-tree-edit-key"] || "").trim();

    if (!rawKey) {
      return res.status(400).json({ success: false, message: "Vui lòng nhập temporary edit key." });
    }

    const shouldActivate = req.body?.activate !== false;
    const session = shouldActivate
      ? await activateTreeEditSessionForAccount(req.user.id, rawKey)
      : await getTreeEditSessionForAccount(req.user.id, rawKey);
    if (!session) {
      return res.status(403).json({ success: false, message: "Temporary edit key không hợp lệ hoặc đã hết hạn." });
    }

    return res.json({
      success: true,
      can_edit: true,
      edit_scope: "limited",
      allowed_node_ids: session.allowedNodeIds,
      member_generation: session.memberGeneration,
      allowed_generations: session.allowedGenerations,
      expires_at: session.expiresAt,
      expires_in_ms: session.expiresInMs,
      message: "Temporary edit key hợp lệ.",
    });
  } catch (error) {
    console.error("verifyTreeEditSession error:", error);
    return res.status(500).json({ success: false, message: "Lỗi xác thực temporary edit key." });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const accountId = req.user.id;
    const { current_password, new_password } = req.body;
    const cur = String(current_password ?? "");
    const next = String(new_password ?? ""); // Không trim: đăng nhập so nguyên văn.

    if (rejectWeakPassword(res, next)) return;
    if (cur === "") {
      return res.status(400).json({ success: false, message: "Vui lòng nhập mật khẩu hiện tại" });
    }

    const [rows] = await db.query("SELECT password, email FROM accounts WHERE id = ? LIMIT 1", [accountId]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: "Không tìm thấy tài khoản" });
    }

    const stored = rows[0].password;
    let match = false;
    try {
      match = await bcrypt.compare(cur, stored);
    } catch {
      match = false;
    }
    if (!match && stored === cur) {
      match = true;
    }

    if (!match) {
      // Không dùng 401: frontend coi mọi 401 có token là phiên hết hạn và đăng xuất.
      return res.status(400).json({ success: false, message: "Mật khẩu hiện tại không đúng" });
    }

    if (rejectWeakPassword(res, next, { email: rows[0].email })) return;
    const hashed = await bcrypt.hash(next, 10);
    await updatePasswordHash(db, accountId, hashed);
    invalidateAccountCache(accountId);
    disconnectAccountSockets(req, accountId);

    // Token cũ đã bị thu hồi; cấp token mới để người đang đổi mật khẩu không bị đăng xuất.
    const roleName = req.user.role_name || getRoleName(req.user.role_id);
    const token = jwt.sign(
      {
        id: accountId,
        account_id: accountId,
        person_id: req.user.person_id,
        role_id: req.user.role_id,
        role_name: roleName,
        role: roleName,
        email: req.user.email,
        profile_completed: Number(req.user.profile_completed || 0),
      },
      getJwtSecret(),
      { expiresIn: process.env.JWT_EXPIRES_IN || "24h" }
    );

    return res.json({ success: true, message: "Đã đổi mật khẩu thành công", token });
  } catch (error) {
    console.error("changePassword error:", error);
    return res.status(500).json({ success: false, message: "Lỗi đổi mật khẩu" });
  }
};
