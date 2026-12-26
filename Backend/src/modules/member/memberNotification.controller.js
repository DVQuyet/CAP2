const { parsePageParams, finishPage } = require("../../shared/utils/pagination");
const db = require("../../config/db");
const { getAccountContext } = require("./memberAccount.helpers");

exports.getNotifications = async (req, res) => {
  try {
    const context = await getAccountContext(req.user.id);
    const { limit, beforeId } = parsePageParams(req.query, { defaultLimit: 50, maxLimit: 100 });
    const cursorSql = beforeId
      ? 'AND (created_at, id) < (SELECT n.created_at, n.id FROM notifications n WHERE n.id = ?)'
      : '';
    const [fetched] = await db.query(
      `
        SELECT id, type, title, message, is_read, link_url, created_at
        FROM notifications
        WHERE (receiver_account_id = ?
           OR (
                receiver_account_id IS NULL
                AND receiver_person_id = ?
              ))
          ${cursorSql}
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      `,
      [req.user.id, context?.person_id || 0, ...(beforeId ? [beforeId] : []), limit + 1]
    );

    const page = finishPage(fetched, limit);
    const rows = page.items;
    // Đếm trên mọi thông báo, không chỉ trang đang trả: client lấy số này làm huy hiệu.
    const [[unread]] = await db.query(
      `SELECT COUNT(*) AS total FROM notifications
       WHERE is_read = 0
         AND (receiver_account_id = ? OR (receiver_account_id IS NULL AND receiver_person_id = ?))`,
      [req.user.id, context?.person_id || 0]
    );
    return res.json({
      success: true,
      notifications: rows,
      unread_count: Number(unread?.total || 0),
      has_more: page.has_more,
      next_before_id: page.next_before_id,
    });
  } catch (error) {
    console.error("getNotifications error:", error);
    return res.status(500).json({ success: false, message: "Khong the tai thong bao" });
  }
};

exports.markNotificationRead = async (req, res) => {
  try {
    const notificationId = Number(req.params.id);
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({ success: false, message: "ID thong bao khong hop le" });
    }

    const context = await getAccountContext(req.user.id);

    await db.query(
      `
        UPDATE notifications
        SET is_read = 1
        WHERE id = ?
          AND (
            receiver_account_id = ?
            OR (
              receiver_account_id IS NULL
              AND receiver_person_id = ?
            )
          )
      `,
      [notificationId, req.user.id, context?.person_id || 0]
    );

    return res.json({ success: true });
  } catch (error) {
    console.error("markNotificationRead error:", error);
    return res.status(500).json({ success: false, message: "Khong the cap nhat thong bao" });
  }
};

exports.markAllNotificationsRead = async (req, res) => {
  try {
    const context = await getAccountContext(req.user.id);

    const [result] = await db.query(
      `
        UPDATE notifications
        SET is_read = 1
        WHERE receiver_account_id = ?
           OR (
                receiver_account_id IS NULL
                AND receiver_person_id = ?
              )
      `,
      [req.user.id, context?.person_id || 0]
    );

    return res.json({ success: true, updated: result.affectedRows || 0 });
  } catch (error) {
    console.error("markAllNotificationsRead error:", error);
    return res.status(500).json({ success: false, message: "Khong the cap nhat thong bao" });
  }
};

exports.createReminder = async (req, res) => {
  try {
    const accountId = req.user.id;
    const { title, date, note } = req.body;
    if (!title || !date) {
      return res.status(400).json({ success: false, message: "Thiếu tiêu đề hoặc ngày sự kiện" });
    }

    const context = await getAccountContext(accountId);
    if (!context || !context.clan_id) {
      return res
        .status(400)
        .json({ success: false, message: "Tài khoản chưa liên kết dòng họ, không thể tạo reminder" });
    }

    const [created] = await db.query(
      "INSERT INTO events (clan_id, title, event_date, description) VALUES (?, ?, ?, ?)",
      [context.clan_id, String(title).trim(), date, note || ""]
    );

    return res.json({
      success: true,
      message: "Tạo nhắc nhở thành công",
      reminder: {
        id: created.insertId,
        title: String(title).trim(),
        event_date: date,
        description: note || "",
      },
    });
  } catch (error) {
    console.error("createReminder error:", error);
    return res.status(500).json({ success: false, message: "Lỗi tạo reminder" });
  }
};
