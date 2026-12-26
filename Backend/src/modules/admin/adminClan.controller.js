const service = require('./adminClan.service');
const { AdminInputError } = require('./adminTransaction');
const { refreshAccountSession } = require('../../shared/utils/accountSession');
const { isDbInputError, sendDbInputError } = require('../../shared/utils/dbInputError');
const { errorResponseBody } = require('../../shared/validation/passwordPolicy');

/** Danh sách dòng họ + số thành viên + số manager + số bài viết + chủ quản */
exports.listClans = async (req, res) => {
  try {
    const period = req.query.period || req.query.range || "all";
    const rows = await service.listClans(period);
    return res.json({ success: true, clans: rows });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    console.error("listClans:", e);
    return res.status(500).json({ success: false, message: "Lỗi danh sách dòng họ" });
  }
};

exports.getTasksByClan = async (req, res) => {
  try {
    const clanId = Number(req.params.clanId);
    if (!Number.isFinite(clanId) || clanId <= 0) {
      return res.status(400).json({ success: false, message: "clan_id không hợp lệ" });
    }

    const { clan, tasks } = await service.tasksForClan(clanId);
    return res.json({ success: true, clan, tasks });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    console.error("getTasksByClan:", e);
    return res.status(500).json({ success: false, message: "Lỗi lấy công việc theo dòng họ" });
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

    const { clanId, manager } = await service.createClan(clanName, history, hallAddress, req.body);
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

exports.updateClan = async (req, res) => {
  try {
    const clanId = Number(req.params.clanId);
    const clanName = String(req.body.clan_name || req.body.name || "").trim();
    const history = req.body.history == null ? null : String(req.body.history).trim();
    const hallAddress = req.body.hall_address == null ? null : String(req.body.hall_address).trim();

    if (!Number.isInteger(clanId) || clanId <= 0) {
      return res.status(400).json({ success: false, message: "clan_id không hợp lệ" });
    }
    if (!clanName) {
      return res.status(400).json({ success: false, message: "Tên dòng họ không được để trống" });
    }

    await service.updateClan(clanId, clanName, history, hallAddress);
    return res.json({ success: true, message: "Đã cập nhật dòng họ" });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    if (isDbInputError(e)) return sendDbInputError(res);
    console.error("updateClan:", e);
    return res.status(500).json({ success: false, message: "Lỗi cập nhật dòng họ" });
  }
};

exports.deleteClan = async (req, res) => {
  try {
    const clanId = Number(req.params.clanId);
    if (!Number.isInteger(clanId) || clanId <= 0) {
      return res.status(400).json({ success: false, message: "clan_id không hợp lệ" });
    }

    const accountIds = await service.deleteClan(clanId);
    accountIds.forEach((id) => refreshAccountSession(req, id));
    return res.json({
      success: true,
      message: "Đã xóa vĩnh viễn dòng họ, tài khoản và phả hệ liên quan khỏi database",
      deleted_account_count: accountIds.length,
      clan_id: clanId,
    });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    console.error("deleteClan:", e);
    return res.status(500).json({ success: false, message: "Lỗi xóa dòng họ" });
  }
};

/** Cây phả hệ + thông tin đầy đủ từng người (có account_id nếu có) */
exports.getClanTree = async (req, res) => {
  try {
    const clanId = Number(req.params.clanId);
    const result = await service.loadClanTreeForAdmin(clanId);
    if (result.error === "bad_id") {
      return res.status(400).json({ success: false, message: "clan_id không hợp lệ" });
    }
    if (result.error === "not_found") {
      return res.status(404).json({ success: false, message: "Không tìm thấy dòng họ" });
    }
    return res.json({ success: true, ...result });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    console.error("getClanTree:", e);
    return res.status(500).json({ success: false, message: "Lỗi tải cây phả hệ" });
  }
};
