const db = require("../../config/db");

// Việc được giao chỉ tính trong dòng họ hiện tại của người nhận: chuyển họ rồi thì phân công cũ không còn hiệu lực.
// Việc cũ chưa ghi clan_id thì lấy họ của sự kiện, rồi của người giao; không xác định được thì không trả.
const FROM_ASSIGNMENTS = `
  FROM manager_task_assignments a
  INNER JOIN manager_tasks t ON t.id = a.task_id
  LEFT JOIN events e ON e.id = t.event_id AND e.clan_id = COALESCE(t.clan_id, e.clan_id)
  INNER JOIN accounts am ON am.id = t.manager_account_id
  LEFT JOIN people pm ON pm.id = am.person_id
  WHERE a.member_account_id = ? AND COALESCE(t.clan_id, e.clan_id, pm.clan_id) = ?`;

async function findAssignedTasks(accountId, clanId) {
  if (!clanId) return [];
  // manager_name không lùi về email: thành viên thường không được nhận liên hệ của người khác.
  const [rows] = await db.query(
    `SELECT a.id, a.task_id, t.title, t.description, t.due_date, t.created_at, t.event_id,
            e.title AS event_title, e.event_date, e.description AS event_description,
            a.status, a.assigned_at, a.completed_at,
            COALESCE(NULLIF(TRIM(pm.display_name), ''), 'Quản lý dòng họ') AS manager_name
     ${FROM_ASSIGNMENTS}
     ORDER BY
       CASE a.status WHEN 'assigned' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END,
       t.created_at DESC, a.id DESC`,
    [accountId, clanId]
  );
  return rows;
}

async function findAssignment(assignmentId, accountId, clanId) {
  if (!clanId) return null;
  const [rows] = await db.query(
    `SELECT a.id, a.status, a.member_account_id, a.member_person_id, t.id AS task_id, t.title, t.manager_account_id
     ${FROM_ASSIGNMENTS} AND a.id = ? LIMIT 1`,
    [accountId, clanId, assignmentId]
  );
  return rows[0] || null;
}

module.exports = { findAssignedTasks, findAssignment };
