const { refreshAccountSession } = require('../../shared/utils/accountSession');
const { isDbInputError, sendDbInputError } = require('../../shared/utils/dbInputError');
const { emitTreeUpdated } = require('../../socket/treeRealtime');
const service = require('./adminAccount.service');
const { AdminInputError } = require('./adminTransaction');

/** Tạo tài khoản Manager mới (role 2, active) gắn một dòng họ */
exports.createManagerAccount = async (req, res) => {
  try {
    const ids = await service.createManagerAccount(req.body);
    return res.status(201).json({
      success: true,
      message: "Đã tạo tài khoản Manager và gán dòng họ",
      ...ids,
    });
  } catch (error) {
    if (error instanceof AdminInputError) return res.status(error.status).json(error.payload);
    if (isDbInputError(error)) return sendDbInputError(res);
    console.error("createManagerAccount:", error);
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(400).json({ success: false, message: "Email đã tồn tại trong hệ thống" });
    }
    return res.status(500).json({ success: false, message: "Lỗi tạo manager" });
  }
};

exports.listAccounts = async (req, res) => {
  try {
    const rows = await service.listAccounts();
    return res.json({ success: true, accounts: rows });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    console.error("listAccounts:", e);
    return res.status(500).json({ success: false, message: "Lỗi danh sách tài khoản" });
  }
};

exports.createAccount = async (req, res) => {
  try {
    const ids = await service.createAccount(req.body);
    return res.status(201).json({ success: true, message: "Đã tạo tài khoản", ...ids });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    if (isDbInputError(e)) return sendDbInputError(res);
    console.error("createAccount:", e);
    if (e.code === "ER_DUP_ENTRY") return res.status(400).json({ success: false, message: "Email đã tồn tại" });
    return res.status(e.status || 500).json({ success: false, message: "Lỗi tạo tài khoản" });
  }
};

exports.updateAccountAccess = async (req, res) => {
  const targetId = Number(req.params.id);
  const selfId = Number(req.user.id);
  try {
    if (!Number.isFinite(targetId)) return res.status(400).json({ success: false, message: "account_id không hợp lệ" });
    const { securityChanged, clanIds } = await service.updateAccountAccess(targetId, selfId, req.body || {});
    if (securityChanged) refreshAccountSession(req, targetId);
    clanIds.forEach((clanId) => emitTreeUpdated(req, clanId, { action: 'person_updated' }));
    return res.json({ success: true, message: "Đã cập nhật tài khoản" });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    if (isDbInputError(e)) return sendDbInputError(res);
    console.error("updateAccountAccess:", e);
    if (e.code === "ER_DUP_ENTRY") return res.status(400).json({ success: false, message: "Email đã tồn tại" });
    return res.status(e.status || 500).json({ success: false, message: "Lỗi cập nhật tài khoản" });
  }
};

exports.deleteAccount = async (req, res) => {
  const targetId = Number(req.params.id);
  const selfId = Number(req.user.id);
  try {
    if (!Number.isFinite(targetId)) return res.status(400).json({ success: false, message: "account_id không hợp lệ" });
    if (targetId === selfId) return res.status(400).json({ success: false, message: "Không thể xóa tài khoản đang đăng nhập" });
    const archived = await service.deleteAccount(targetId, req.user.id);
    refreshAccountSession(req, targetId);
    if (archived.clan_id) emitTreeUpdated(req, archived.clan_id, { action: 'person_deleted', person_id: archived.person_id });
    return res.json({
      success: true,
      archived: true,
      message: "Đã chuyển tài khoản và hồ sơ gia phả vào Kho lưu trữ. Có thể phục hồi sau này.",
      account_id: archived.account_id,
      person_id: archived.person_id,
    });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    console.error("deleteAccount:", e);
    return res.status(500).json({ success: false, message: "Lỗi lưu trữ tài khoản" });
  }
};
