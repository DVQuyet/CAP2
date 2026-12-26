const me = require("./me.service");

function send(res, { status, body }) {
  return status ? res.status(status).json(body) : res.json(body);
}

exports.updateMyProfile = async (req, res) => {
  const accountId = me.toPositiveId(req.user?.id || req.user?.account_id);
  if (!accountId) return res.status(401).json({ success: false, message: "Chua dang nhap." });
  return me.withConnection(async connection => {
    const result = await me.updateMyProfile(connection, accountId, req.user, req.body);
    return send(res, result);
  }, error => {
    console.error("updateMyProfile error:", error);
    return res.status(500).json({ success: false, message: "Khong the luu ho so." });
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
