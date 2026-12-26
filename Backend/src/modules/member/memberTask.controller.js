const { eventStatusSql, eventStatusParams } = require('../../shared/utils/eventStatus');
const { parsePageParams, finishPage } = require("../../shared/utils/pagination");
const db = require("../../config/db");
const { isAdmin } = require("../../config/permissions");
const { getAccountContext } = require("./memberAccount.helpers");
const { ensureTaskTables } = require("./memberTasks.helpers");
const { findAssignedTasks, findAssignment } = require("./memberTask.repository");
const { emitNotificationToAccount } = require("./memberRealtime.helpers");
const { createNotification } = require("../../shared/utils/notifications");
const { tryDelivery } = require("../manager/notification.service");

exports.getAssignedTasks = async (req, res) => {
  try {
    await ensureTaskTables();
    const context = await getAccountContext(req.user.id);
    const tasks = await findAssignedTasks(req.user.id, context?.clan_id);
    return res.json({ success: true, tasks });
  } catch (error) {
    console.error("getAssignedTasks(member) error:", error);
    return res.status(500).json({ success: false, message: "Lỗi lấy công việc được giao" });
  }
};

exports.getAssignedEvents = async (req, res) => {
  try {
    const accountId = req.user.id;
    const context = await getAccountContext(accountId);
    if (!context || !context.clan_id) {
      return res.json({ success: true, events: [] });
    }

    // Phân trang keyset chỉ bật khi client gửi limit/before_id (thứ tự tăng dần: con trỏ là sự kiện cuối trang trước).
    const paged = req.query.limit !== undefined || req.query.before_id !== undefined || req.query.beforeId !== undefined;
    const { limit, beforeId } = parsePageParams(req.query, { defaultLimit: 30, maxLimit: 100 });
    const params = [...eventStatusParams(), accountId, accountId, context.clan_id];
    let cursorSql = "";
    if (paged && beforeId) {
      cursorSql = " AND (COALESCE(e.start_date, e.event_date), e.id) > (SELECT COALESCE(ec.start_date, ec.event_date), ec.id FROM events ec WHERE ec.id = ?)";
      params.push(beforeId);
    }
    let sql = `
      SELECT
        e.id,
        e.clan_id,
        e.title,
        e.event_date,
        COALESCE(e.start_date, e.event_date) AS start_date,
        COALESCE(e.end_date, e.start_date, e.event_date) AS end_date,
        ${eventStatusSql} AS status,
        e.description,
        (
          SELECT COUNT(*)
          FROM manager_tasks mt
          INNER JOIN manager_task_assignments mta ON mta.task_id = mt.id
          WHERE mt.event_id = e.id AND mta.member_account_id = ?
        ) AS my_task_count,
        (
          SELECT COUNT(*)
          FROM manager_tasks mt
          INNER JOIN manager_task_assignments mta ON mta.task_id = mt.id
          WHERE mt.event_id = e.id AND mta.member_account_id = ? AND mta.status = 'completed'
        ) AS my_completed_task_count
      FROM events e
      WHERE e.clan_id = ?${cursorSql}
      HAVING status IN ('ongoing', 'upcoming')
      ORDER BY COALESCE(e.start_date, e.event_date) ASC, e.id ASC
    `;

    if (!paged) {
      const [rows] = await db.query(sql, params);
      return res.json({ success: true, events: rows });
    }
    sql += " LIMIT ?";
    params.push(limit + 1);
    const [fetched] = await db.query(sql, params);
    const page = finishPage(fetched, limit);
    return res.json({ success: true, events: page.items, has_more: page.has_more, next_before_id: page.next_before_id });
  } catch (error) {
    console.error("getAssignedEvents error:", error);
    return res.status(500).json({ success: false, message: "Lỗi lấy danh sách sự kiện" });
  }
};

async function notifyTaskStatus(req, member, task, assignmentId, status) {
  // Người giao đã sang họ khác thì không nhận tên thành viên và nội dung việc của họ này nữa.
  const manager = await getAccountContext(task.manager_account_id);
  if (!manager?.account_id || !(isAdmin(manager) || Number(manager.clan_id) === Number(member.clan_id))) return;
  const memberName = member?.display_name
    || [member?.surname, member?.middle_name, member?.first_name].filter(Boolean).join(" ")
    || `Thành viên #${task.member_account_id}`;

  req.app?.locals?.io?.to(`account_${task.manager_account_id}`).emit("task_status_updated", {
    task_id: task.task_id,
    assignment_id: assignmentId,
    status,
    completed_at: status === "completed" ? new Date().toISOString() : null,
    member_account_id: task.member_account_id,
    member_name: memberName,
  });
  if (status !== "completed") return;

  const notice = {
    type: "task_completed",
    title: "Công việc đã hoàn thành",
    message: `${memberName} đã hoàn thành công việc: "${task.title}"`,
    link_url: `/manager/tasks/${task.task_id}`,
  };
  const id = await createNotification({ accountId: task.manager_account_id, ...notice });
  await emitNotificationToAccount(req, task.manager_account_id, {
    id, ...notice, is_read: 0, created_at: new Date().toISOString(), taskId: task.task_id,
  });
}

exports.updateTaskStatus = async (req, res) => {
  try {
    await ensureTaskTables();
    const assignmentId = Number(req.params.id);
    const nextStatus = String(req.body.status || "").trim();
    if (!Number.isFinite(assignmentId)) {
      return res.status(400).json({ success: false, message: "ID công việc không hợp lệ" });
    }
    if (!["in_progress", "completed"].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: "Trạng thái không hợp lệ" });
    }

    const member = await getAccountContext(req.user.id);
    const task = await findAssignment(assignmentId, req.user.id, member?.clan_id);
    if (!task) {
      return res.status(404).json({ success: false, message: "Không tìm thấy công việc được giao" });
    }
    if (task.status === "completed") {
      return res.json({ success: true, message: "Công việc này đã hoàn thành trước đó" });
    }

    // Quản lý có thể vừa xác nhận hoàn thành: không kéo việc đã xong về "đang làm".
    const [result] = await db.query(
      `
        UPDATE manager_task_assignments
        SET status = ?, completed_at = CASE WHEN ? = 'completed' THEN CURRENT_TIMESTAMP ELSE completed_at END
        WHERE id = ? AND status <> 'completed'
      `,
      [nextStatus, nextStatus, assignmentId]
    );
    if (!result.affectedRows) {
      return res.json({ success: true, message: "Công việc này đã hoàn thành trước đó" });
    }

    // Trạng thái đã ghi: lỗi báo cho quản lý không được biến thành lỗi cập nhật.
    await tryDelivery("trạng thái công việc", () => notifyTaskStatus(req, member, task, assignmentId, nextStatus));
    return res.json({ success: true, message: "Đã cập nhật trạng thái công việc" });
  } catch (error) {
    console.error("updateTaskStatus error:", error);
    return res.status(500).json({ success: false, message: "Lỗi cập nhật trạng thái công việc" });
  }
};
