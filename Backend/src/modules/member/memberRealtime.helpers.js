const db = require("../../config/db");
const { ensureNotificationSchema } = require("../../shared/utils/notifications");
const { getClanManagerAccounts } = require("../manager/managerClan.service");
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
      // Chỉ quản lý nhận: thành viên không được biết ai đang có gì chờ duyệt.
      io?.to(`account_${managerAccountId}`).emit("pending_approval_changed", realtimePendingPayload);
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
        console.error("notify manager pending approval error:", error);      }
    })
  );
};

module.exports = {
  emitNotificationToAccount,
  notifyManagersAboutPendingApproval,
};
