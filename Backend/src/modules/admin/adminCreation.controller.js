const { isDbInputError, sendDbInputError } = require('../../shared/utils/dbInputError');
const { errorResponseBody } = require('../../shared/validation/passwordPolicy');
const { treeChanged } = require('../../shared/treeUpdate.controller');
const { AdminInputError } = require('./adminTransaction');
const service = require('./adminAccount.service');
const clans = require('./adminClan.service');

/** Tạo tài khoản Manager mới (role 2, active) gắn một dòng họ */
exports.createManagerAccount = async (req, res) => {
  try {
    const ids = await service.createManagerAccount(req.body);
    if (ids.person_id) await treeChanged(req, 'person_created', () => req.body.clan_id);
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

exports.createAccount = async (req, res) => {
  try {
    const ids = await service.createAccount(req.body);
    const status = String(req.body.status ?? '').trim() || 'active';
    if (ids.person_id && status === 'active') await treeChanged(req, 'person_created', () => req.body.clan_id);
    return res.status(201).json({ success: true, message: "Đã tạo tài khoản", ...ids });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    if (isDbInputError(e)) return sendDbInputError(res);
    console.error("createAccount:", e);
    if (e.code === "ER_DUP_ENTRY") return res.status(400).json({ success: false, message: "Email đã tồn tại" });
    return res.status(e.status || 500).json({ success: false, message: "Lỗi tạo tài khoản" });
  }
};

exports.createClan = async (req, res) => {
  try {
    const clanName = String(req.body.clan_name || req.body.name || "").trim();
    const history = req.body.history == null ? null : String(req.body.history).trim();
    const hallAddress = req.body.hall_address == null ? null : String(req.body.hall_address).trim();

    if (!clanName) {
      return res.status(400).json({ success: false, message: "Tên dòng họ không được để trống" });
    }

    const { clanId, manager } = await clans.createClan(clanName, history, hallAddress, req.body);
    if (manager?.person_id) await treeChanged(req, 'person_created', () => clanId);
    return res.status(201).json({
      success: true,
      message: manager ? "Đã thêm dòng họ và tài khoản Manager phụ trách" : "Đã thêm dòng họ",
      clan: { id: clanId, clan_name: clanName, history, hall_address: hallAddress },
      manager,
    });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    if (isDbInputError(e)) return sendDbInputError(res);
    console.error("createClan:", e);
    if (e.code === "ER_DUP_ENTRY") {
      return res.status(400).json({ success: false, message: "Email Manager đã tồn tại trong hệ thống" });
    }
    return res.status(e.status || 500).json(errorResponseBody(e, "Lỗi tạo dòng họ"));
  }
};
