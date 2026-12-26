const db = require("../../config/db");
const { ensureNotificationSchema } = require("../../shared/utils/notifications");
const { timeZone } = require('../../shared/utils/vietnamDate');
const emitNotificationToAccount = async (req, receiverAccountId, payload) => {
  const io = req.app?.locals?.io;

  if (!io || !receiverAccountId) {
    return;
  }

  const realtimePayload = {
    id: payload.id || `member-${Date.now()}`,
    title: payload.title || "Thông báo mới",
    message: payload.message || "Bạn có cập nhật mới trong hệ thống.",
    link_url: payload.link_url || payload.linkUrl || "/manager/tasks",
    is_read: Number(payload.is_read ?? 0),
    created_at: payload.created_at || new Date().toISOString(),
    ...payload,
    time: new Date().toLocaleTimeString(undefined, { timeZone }),
  };

  io.to(`account_${receiverAccountId}`).emit("new_notification", realtimePayload);

};

const emitToClan = (req, clanId, eventName, payload) => {
  const io = req.app?.locals?.io;

  if (!io || !clanId) {
    return;
  }

  io.to(`clan_${clanId}`).emit(eventName, payload);

};

// Dòng họ của quản lý xác định như getManagerClanId: hồ sơ chính, rồi liên kết đang hoạt động đầu tiên.
const getClanManagerAccounts = async (clanId) => {
  if (!clanId) return [];

  const [rows] = await db.query(
    `
      SELECT DISTINCT a.id AS account_id
      FROM accounts a
      LEFT JOIN people p ON p.id = a.person_id
      WHERE a.role_id = 2
        AND a.status = 'active'
        AND COALESCE(p.clan_id, (
          SELECT ac.clan_id FROM account_clans ac
          WHERE ac.account_id = a.id AND ac.status = 'active'
          ORDER BY ac.id ASC LIMIT 1
        )) = ?
    `,
    [clanId]
  );

  return rows.map((row) => row.account_id).filter(Boolean);
};

const notifyManagersAboutPendingApproval = async (req, {
  clanId,
  relatedType,
  relatedId,
  title,
  message,
}) => {
  if (!clanId) return;

  const realtimePendingPayload = {
    type: relatedType,
    action: "created",
    id: Number(relatedId),
    clanId,
    at: new Date().toISOString(),
  };

  emitToClan(req, clanId, "pending_approval_changed", realtimePendingPayload);

  let managerAccountIds = [];

  try {
    managerAccountIds = await getClanManagerAccounts(clanId);
  } catch (error) {
    console.error("getClanManagerAccounts error:", error);
    return;
  }

  const io = req.app?.locals?.io;

  await Promise.all(
    managerAccountIds.map(async (managerAccountId) => {
      try {
        await ensureNotificationSchema();

        const [notificationResult] = await db.query(
          `
            INSERT INTO notifications
              (receiver_account_id, type, title, message, link_url)
            VALUES (?, ?, ?, ?, ?)
          `,
          [
            managerAccountId,
            "pending_approval",
            title,
            message,
            "/manager/pending",
          ]
        );

        if (io) {
          io.to(`account_${managerAccountId}`).emit(
            "pending_approval_changed",
            realtimePendingPayload
          );
        }

        await emitNotificationToAccount(req, managerAccountId, {
          id: notificationResult.insertId,
          type: "pending_approval",
          title,
          message,
          link_url: "/manager/pending",
          is_read: 0,
          created_at: new Date().toISOString(),
          relatedType,
          relatedId: Number(relatedId),
        });
      } catch (error) {
        console.error("notify manager pending approval error:", error);

        if (io) {
          io.to(`account_${managerAccountId}`).emit(
            "pending_approval_changed",
            realtimePendingPayload
          );
        }
      }
    })
  );
};

module.exports = {
  emitNotificationToAccount,
  emitToClan,
  getClanManagerAccounts,
  notifyManagersAboutPendingApproval,
};
