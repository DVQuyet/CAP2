const db = require("../../config/db");
const { getManagerClanId } = require("../manager/managerClan.service");
const { isManager } = require("../../config/permissions");
const { finishPasswordInvite } = require("./invitationActivation.controller");
const { ensureInvitationSchema, hashInviteToken, markExpiredInvitations } = require("./invitation.service");
const { checkExpiry } = require("./invitationGate.service");
const { createInvitation } = require("./invitationCreate.service");
const { acceptInvitation, checkInvitation } = require("./invitationAccept.service");

exports.createInvitation = async (req, res) => {
  try {
    const { status, body } = await createInvitation(req.user, req.body);
    return res.status(status).json(body);
  } catch (error) {
    console.error("createInvitation error:", error);
    return res.status(500).json({ success: false, message: "Không thể tạo lời mời." });
  }
};

exports.listInvitations = async (req, res) => {
  try {
    await ensureInvitationSchema();
    await markExpiredInvitations();

    let where = "1 = 1";
    const params = [];

    if (isManager(req.user)) {
      const clanId = await getManagerClanId(req.user.id || req.user.account_id);
      if (!clanId) return res.json({ success: true, invitations: [] });
      where += " AND i.clan_id = ?";
      params.push(clanId);
    }

    const [rows] = await db.query(
      `SELECT i.id, i.email, i.clan_id, c.clan_name, i.role, i.generation,
              CASE WHEN i.accepted_at IS NOT NULL THEN 'accepted' ELSE i.status END AS status, i.expires_at,
              i.accepted_at, i.created_at, inviter.email AS invited_by_email
       FROM invitations i
       LEFT JOIN clans c ON c.id = i.clan_id
       LEFT JOIN accounts inviter ON inviter.id = i.invited_by_account_id
       WHERE ${where}
       ORDER BY i.created_at DESC
       LIMIT 100`,
      params
    );

    // Có thể qua hạn trong lúc chờ đọc danh sách sau lần quét.
    for (const row of rows) {
      if (row.status === "pending" && checkExpiry(row)) row.status = "expired";
    }
    return res.json({ success: true, invitations: rows });
  } catch (error) {
    console.error("listInvitations error:", error);
    return res.status(500).json({ success: false, message: "Không thể tải danh sách lời mời." });
  }
};

exports.verifyInvitation = async (req, res) => {
  try {
    await ensureInvitationSchema();
    await markExpiredInvitations();

    const token = String(req.query?.token || "").trim();
    if (!token) {
      return res.status(400).json({ success: false, message: "Thiếu mã lời mời." });
    }

    const [rows] = await db.query(
      `SELECT id, email, role, clan_id, generation, status, expires_at, accepted_at
       FROM invitations
       WHERE token_hash = ?
       LIMIT 1`,
      [hashInviteToken(token)]
    );
    const invitation = rows[0];

    const invalid = checkInvitation(invitation);
    if (invalid) {
      const { status, body, used = false } = invalid;
      if (!invitation) return res.status(status).json(body);
      return res.status(status).json({ ...body, expired: status === 410, used });
    }

    return res.json({
      success: true,
      email: invitation.email,
      expired: false,
      used: false,
      role: invitation.role,
      clan_id: invitation.clan_id,
      generation: invitation.generation || null,
      expires_at: invitation.expires_at,
    });
  } catch (error) {
    console.error("verifyInvitation error:", error);
    return res.status(500).json({ success: false, message: "Không thể kiểm tra lời mời." });
  }
};

exports.acceptInvitation = async (req, res) => {
  try {
    const { status, body, treeClanId } = await acceptInvitation(req.body);
    // Tài khoản vừa đổi trạng thái, vai trò, mật khẩu: bỏ trạng thái nhớ đệm và phiên cũ, không thì token mới bị báo "đã khóa".
    if (body.success) await finishPasswordInvite(req, body.user.id, treeClanId);
    return res.status(status).json(body);
  } catch (error) {
    console.error("acceptInvitation error:", error);
    return res.status(500).json({ success: false, message: "Không thể chấp nhận lời mời." });
  }
};
