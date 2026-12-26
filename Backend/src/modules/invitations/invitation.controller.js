const db = require("../../config/db");
const { getManagerClanId } = require("../manager/managerClan.service");
const { isManager } = require("../../config/permissions");
const { refreshAccountSession } = require("../../shared/utils/accountSession");
const { ensureInvitationSchema, hashInviteToken, markExpiredInvitations } = require("./invitation.service");
const { createInvitation } = require("./invitationCreate.service");
const { acceptInvitation } = require("./invitationAccept.service");

exports.createInvitation = async (req, res) => {
  try {
    const { status, body } = await createInvitation(req.user, req.body);
    return res.status(status).json(body);
  } catch (error) {
    console.error("createInvitation error:", error);
    return res.status(500).json({ success: false, message: "Khong the tao loi moi." });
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
      `SELECT i.id, i.email, i.clan_id, c.clan_name, i.role, i.generation, i.status, i.expires_at,
              i.accepted_at, i.created_at, inviter.email AS invited_by_email
       FROM invitations i
       LEFT JOIN clans c ON c.id = i.clan_id
       LEFT JOIN accounts inviter ON inviter.id = i.invited_by_account_id
       WHERE ${where}
       ORDER BY i.created_at DESC
       LIMIT 100`,
      params
    );

    return res.json({ success: true, invitations: rows });
  } catch (error) {
    console.error("listInvitations error:", error);
    return res.status(500).json({ success: false, message: "Khong the tai danh sach loi moi." });
  }
};

exports.verifyInvitation = async (req, res) => {
  try {
    await ensureInvitationSchema();
    await markExpiredInvitations();

    const token = String(req.query?.token || "").trim();
    if (!token) {
      return res.status(400).json({ success: false, message: "Thieu token loi moi." });
    }

    const [rows] = await db.query(
      `SELECT id, email, role, clan_id, generation, status, expires_at, accepted_at
       FROM invitations
       WHERE token_hash = ?
       LIMIT 1`,
      [hashInviteToken(token)]
    );
    const invitation = rows[0];

    if (!invitation) {
      return res.status(404).json({ success: false, message: "Lời mời không hợp lệ." });
    }

    const expired = new Date(invitation.expires_at).getTime() <= Date.now() || invitation.status === "expired";
    const used = invitation.status === "accepted" || Boolean(invitation.accepted_at);
    const revoked = invitation.status === "revoked";

    if (expired) {
      return res.status(410).json({ success: false, expired: true, used: false, message: "Loi moi da het han." });
    }
    if (used) {
      return res.status(409).json({ success: false, expired: false, used: true, message: "Loi moi da duoc su dung." });
    }
    if (revoked) {
      return res.status(409).json({ success: false, expired: false, used: false, message: "Loi moi da bi thu hoi." });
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
    return res.status(500).json({ success: false, message: "Khong the kiem tra loi moi." });
  }
};

exports.acceptInvitation = async (req, res) => {
  try {
    const { status, body } = await acceptInvitation(req.body);
    // Tài khoản vừa đổi trạng thái, vai trò, mật khẩu: bỏ trạng thái nhớ đệm và phiên cũ, không thì token mới bị báo "đã khóa".
    if (body.success) refreshAccountSession(req, body.user.id);
    return res.status(status).json(body);
  } catch (error) {
    console.error("acceptInvitation error:", error);
    return res.status(500).json({ success: false, message: "Khong the chap nhan loi moi." });
  }
};
