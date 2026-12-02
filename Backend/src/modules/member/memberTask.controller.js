const { parsePageParams, finishPage } = require("../../shared/utils/pagination");
const db = require("../../config/db");
const { getAccountContext } = require("./memberAccount.helpers");
const { ensureTaskTables } = require("./memberTasks.helpers");
const { emitNotificationToAccount } = require("./memberRealtime.helpers");

exports.getAssignedTasks = async (req, res) => {
  try {
    await ensureTaskTables();
    const accountId = req.user.id;
    const [rows] = await db.query(
      `
        SELECT
          a.id,
          a.task_id,
          t.title,
          t.description,
          t.due_date,
          t.created_at,
          t.event_id,
          e.title AS event_title,
          e.event_date,
          e.description AS event_description,
          a.status,
          a.assigned_at,
          a.completed_at,
          COALESCE(pm.display_name, am.email, 'Manager') AS manager_name
        FROM manager_task_assignments a
        INNER JOIN manager_tasks t ON t.id = a.task_id
        LEFT JOIN events e ON e.id = t.event_id
        INNER JOIN accounts am ON am.id = t.manager_account_id
        LEFT JOIN people pm ON pm.id = am.person_id
        WHERE a.member_account_id = ?
        ORDER BY
          CASE a.status
            WHEN 'assigned' THEN 0
            WHEN 'in_progress' THEN 1
            WHEN 'completed' THEN 2
            ELSE 3
          END,
          t.created_at DESC,
          a.id DESC
      `,
      [accountId]
    );
    return res.json({ success: true, tasks: rows });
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
    const params = [accountId, accountId, context.clan_id];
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
        CASE
            WHEN COALESCE(e.end_date, e.start_date, e.event_date) < CURDATE() THEN 'ended'
            WHEN COALESCE(e.start_date, e.event_date) <= CURDATE()
              AND COALESCE(e.end_date, e.start_date, e.event_date) >= CURDATE() THEN 'ongoing'
            ELSE 'upcoming'
        END AS status,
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

    const [rows] = await db.query(
      `
        SELECT
          a.id,
          a.status,
          a.member_account_id,
          a.member_person_id,
          t.id AS task_id,
          t.title,
          t.manager_account_id
        FROM manager_task_assignments a
        INNER JOIN manager_tasks t ON t.id = a.task_id
        WHERE a.id = ? AND a.member_account_id = ?
        LIMIT 1
      `,
      [assignmentId, req.user.id]
    );
    const task = rows[0];
    if (!task) {
      return res.status(404).json({ success: false, message: "Không tìm thấy công việc được giao" });
    }
    if (task.status === "completed") {
      return res.json({ success: true, message: "Công việc này đã hoàn thành trước đó" });
    }

    await db.query(
      `
        UPDATE manager_task_assignments
        SET status = ?, completed_at = CASE WHEN ? = 'completed' THEN CURRENT_TIMESTAMP ELSE completed_at END
        WHERE id = ?
      `,
      [nextStatus, nextStatus, assignmentId]
    );

    const memberContext = await getAccountContext(req.user.id);
const memberName =
  memberContext?.display_name ||
  [memberContext?.surname, memberContext?.middle_name, memberContext?.first_name].filter(Boolean).join(" ") ||
  `Thanh vien #${task.member_account_id}`;

const io = req.app?.locals?.io;

if (io) {
  io.to(`account_${task.manager_account_id}`).emit("task_status_updated", {
    task_id: task.task_id,
    assignment_id: assignmentId,
    status: nextStatus,
    completed_at: nextStatus === "completed" ? new Date().toISOString() : null,
    member_account_id: task.member_account_id,
    member_name: memberName,
  });

}

if (nextStatus === "completed") {
  const managerContext = await getAccountContext(task.manager_account_id);

  if (managerContext?.account_id) {
    const notificationTitle = "Công việc đã hoàn thành";
    const notificationMessage = `${memberName} đã hoàn thành công việc: "${task.title}"`;
    const notificationLink = `/manager/tasks/${task.task_id}`;

    const [notificationResult] = await db.query(
      "INSERT INTO notifications (receiver_account_id, type, title, message, link_url) VALUES (?, ?, ?, ?, ?)",
      [
        task.manager_account_id,
        "task_completed",
        notificationTitle,
        notificationMessage,
        notificationLink,
      ]
    );

    await emitNotificationToAccount(req, task.manager_account_id, {
      id: notificationResult.insertId,
      type: "task_completed",
      title: notificationTitle,
      message: notificationMessage,
      link_url: notificationLink,
      is_read: 0,
      created_at: new Date().toISOString(),
      taskId: task.task_id,
    });
  }
}


    if (nextStatus === "completed") {
      const managerContext = await getAccountContext(task.manager_account_id);
      const memberContext = await getAccountContext(req.user.id);
      if (managerContext?.account_id) {
        const memberName =
          memberContext?.display_name ||
          [memberContext?.surname, memberContext?.middle_name, memberContext?.first_name].filter(Boolean).join(" ") ||
          `Thanh vien #${task.member_account_id}`;

        const notificationTitle = "Công việc đã hoàn thành";
        const notificationMessage = `${memberName} đã hoàn thành công việc: "${task.title}"`;
        const notificationLink = `/manager/tasks/${task.task_id}`;

        const [notificationResult] = await db.query(
          "INSERT INTO notifications (receiver_account_id, type, title, message, link_url) VALUES (?, ?, ?, ?, ?)",
          [
            task.manager_account_id,
            "task_completed",
            notificationTitle,
            notificationMessage,
            notificationLink,
          ]
        );

        await emitNotificationToAccount(req, task.manager_account_id, {
          id: notificationResult.insertId,
          type: "task_completed",
          title: notificationTitle,
          message: notificationMessage,
          link_url: notificationLink,
          is_read: 0,
          created_at: new Date().toISOString(),
          taskId: task.task_id,
        }); 
        const io = req.app?.locals?.io;

        if (io) {
          io.to(`account_${task.manager_account_id}`).emit("task_status_updated", {
            task_id: task.task_id,
            assignment_id: assignmentId,
            status: "completed",
            completed_at: new Date().toISOString(),
            member_account_id: task.member_account_id,
            member_name: memberName,
          });

        }

      }
    }

    return res.json({ success: true, message: "Đã cập nhật trạng thái công việc" });
  } catch (error) {
    console.error("updateTaskStatus error:", error);
    return res.status(500).json({ success: false, message: "Lỗi cập nhật trạng thái công việc" });
  }
};
