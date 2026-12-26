const me = require("./me.service");
const { treeChanged, send } = require("../../shared/treeUpdate.controller");

exports.updateMyProfile = async (req, res) => {
  const accountId = me.toPositiveId(req.user?.id || req.user?.account_id);
  if (!accountId) return res.status(401).json({ success: false, message: "Chưa đăng nhập." });
  return me.withConnection(async connection => {
    const result = await me.updateMyProfile(connection, accountId, req.user, req.body);
    if (result.treeAction) await treeChanged(req, result.treeAction, () => result.body.profile.clan_id);
    return send(res, result);
  }, error => {
    console.error("updateMyProfile error:", error);
    return res.status(500).json({ success: false, message: "Không thể lưu hồ sơ." });
  });
};

exports.getMyContext = async (req, res) => {
  try {
    return send(res, await me.getMyContext(req.user));
  } catch (error) {
    console.error("getMyContext error:", error);
    return res.status(500).json({ success: false, message: "Không thể lấy ngữ cảnh tài khoản." });
  }
};

exports.listContextPeople = async (req, res) => {
  try {
    return send(res, await me.listContextPeople(req.user, req.query));
  } catch (error) {
    console.error("listContextPeople error:", error);
    return res.status(500).json({ success: false, message: "Không thể tải danh sách thành viên." });
  }
};

exports.setCurrentPerson = async (req, res) => {
  return me.withConnection(async connection => {
    const result = await me.setCurrentPerson(connection, req.user, req.body);
    return send(res, result);
  }, error => {
    console.error("setCurrentPerson error:", error);
    return res.status(500).json({ success: false, message: "Không thể lưu thành viên hiện tại." });
  });
};

// Dùng bởi scripts/migrate.js để chạy trước các bước chỉnh schema.
module.exports.ensureAccountPeopleTable = me.ensureAccountPeopleTable;
