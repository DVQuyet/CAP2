const db = require("../../config/db");
const { vietnamToday, vietnamMidnight } = require("../../shared/utils/vietnamDate");
const { addDays } = require("../../shared/utils/isoCalendar");
const NO_TABLE_OR_COLUMN_ADMIN = new Set(['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR']);
const queryMaybeAdmin = async(connection, sql, params = []) => {
  try {
    return await connection.query(sql, params);
  } catch (error) {
    if (NO_TABLE_OR_COLUMN_ADMIN.has(error.code)) {
      return [{ affectedRows: 0 }, []];
    }
    throw error;
  }
};

// Mốc đầu kỳ lọc (giây Unix) tính theo giờ Việt Nam: phiên DB chạy UTC nên ngày của DB lệch từ 0h đến 7h sáng.
// Trả null khi không lọc ("all" hoặc giá trị lạ).
const dashboardPeriodStart = (period = "all", now = new Date()) => {
  const value = String(period || "all").toLowerCase();
  const today = vietnamToday(now);
  if (value === "day") return vietnamMidnight(today);
  if (value === "week") return vietnamMidnight(addDays(today, -7));
  if (value === "month") return vietnamMidnight(`${today.slice(0, 7)}-01`);
  return null;
};

const withDateFilter = (start, alias) => (start === null ? "1=1" : `${alias}.created_at >= FROM_UNIXTIME(?)`);

async function listClans(period, now = new Date()) {
  const start = dashboardPeriodStart(period, now);
  const peopleFilter = withDateFilter(start, "p");
  const postFilter = withDateFilter(start, "po");
  const taskFilter = withDateFilter(start, "mt");

  const [rows] = await db.query(`
    SELECT c.id, c.clan_name, c.history, c.hall_address, c.created_at,
      (SELECT COUNT(*) FROM people p WHERE p.clan_id = c.id AND ${peopleFilter}) AS member_count,
      (SELECT COUNT(*) FROM posts po WHERE po.clan_id = c.id AND ${postFilter}) AS post_count,
      COALESCE(tasks.task_count, 0) AS task_count,
      COALESCE(tasks.open_task_count, 0) AS open_task_count,
      COALESCE(tasks.completed_task_count, 0) AS completed_task_count,
      (
        SELECT COUNT(DISTINCT a.id)
        FROM accounts a
        LEFT JOIN people mp ON mp.id = a.person_id
        LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
        WHERE a.role_id = 2 AND (mp.clan_id = c.id OR ac.clan_id = c.id)
      ) AS manager_count,
      (
        SELECT COALESCE(NULLIF(mp.display_name, ''), a.email)
        FROM accounts a
        LEFT JOIN people mp ON mp.id = a.person_id
        LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
        WHERE a.role_id = 2 AND (mp.clan_id = c.id OR ac.clan_id = c.id)
        ORDER BY a.id ASC LIMIT 1
      ) AS owner_name
    FROM clans c
    LEFT JOIN (
      SELECT mt.clan_id, COUNT(*) AS task_count,
             COUNT(CASE WHEN mta.status <> 'completed' THEN 1 END) AS open_task_count,
             COUNT(CASE WHEN mta.status = 'completed' THEN 1 END) AS completed_task_count
      FROM manager_task_assignments mta
      INNER JOIN manager_tasks mt ON mt.id = mta.task_id
      WHERE ${taskFilter}
      GROUP BY mt.clan_id
    ) tasks ON tasks.clan_id = c.id
    ORDER BY c.id ASC
  `, start === null ? [] : [start, start, start]); // một tham số cho mỗi bộ lọc, theo thứ tự trong câu SQL
  return rows;
}

async function clanDetails(clanId) {
  const [clans] = await db.query(
    "SELECT id, clan_name, history, hall_address FROM clans WHERE id = ? LIMIT 1",
    [clanId]
  );
  return clans[0];
}

async function tasksForClan(clanId) {
  const [tasks] = await db.query(
    `
      SELECT
        a.id,
        a.task_id,
        t.title,
        t.description,
        t.due_date,
        t.created_at,
        t.clan_id,
        t.event_id,
        e.title AS event_title,
        e.event_date,
        e.description AS event_description,
        c.clan_name,
        a.status,
        a.assigned_at,
        a.completed_at,
        m.id AS manager_id,
        COALESCE(mp.display_name, m.email) AS manager_name,
        member.id AS member_person_id,
        ma.id AS member_id,
        member.display_name AS member_name,
        member.surname,
        member.middle_name,
        member.first_name
      FROM manager_task_assignments a
      INNER JOIN manager_tasks t ON t.id = a.task_id
      LEFT JOIN events e ON e.id = t.event_id
      LEFT JOIN clans c ON c.id = t.clan_id
      INNER JOIN accounts m ON m.id = t.manager_account_id
      LEFT JOIN people mp ON mp.id = m.person_id
      INNER JOIN accounts ma ON ma.id = a.member_account_id
      INNER JOIN people member ON member.id = a.member_person_id
      WHERE t.clan_id = ?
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
    [clanId]
  );
  return tasks;
}

async function nameExists(clanName, exceptId, connection = db) {
  const [rows] = exceptId == null
    ? await connection.query('SELECT id FROM clans WHERE LOWER(clan_name) = LOWER(?) LIMIT 1', [clanName])
    : await connection.query('SELECT id FROM clans WHERE LOWER(clan_name) = LOWER(?) AND id <> ? LIMIT 1', [clanName, exceptId]);
  return rows.length > 0;
}

async function insertClan(connection, clanName, history, hallAddress) {
  const [result] = await connection.query(
    "INSERT INTO clans (clan_name, history, hall_address) VALUES (?, ?, ?)",
    [clanName, history || null, hallAddress || null]
  );
  return result.insertId;
}

async function findClan(clanId, connection = db) {
  const [rows] = await connection.query("SELECT id, clan_name FROM clans WHERE id = ? LIMIT 1", [clanId]);
  return rows[0];
}

// Mọi tài khoản dính tới dòng họ, kèm thông tin để service quyết định xóa hay chỉ gỡ khỏi dòng họ.
async function accountsLinkedToClan(connection, clanId) {
  const [rows] = await connection.query(
    `
    SELECT a.id, a.role_id, p.clan_id AS person_clan_id,
      (SELECT COUNT(*) FROM account_clans other WHERE other.account_id = a.id AND other.clan_id <> ?) AS other_clans
    FROM accounts a
    LEFT JOIN people p ON p.id = a.person_id
    WHERE p.clan_id = ? OR a.id IN (SELECT ac.account_id FROM account_clans ac WHERE ac.clan_id = ?)
    `,
    [clanId, clanId, clanId]
  );
  return rows;
}

async function deleteClan(connection, clanId, accountIds) {

  if (accountIds.length) {
    const placeholders = accountIds.map(() => '?').join(',');
    await queryMaybeAdmin(connection, `DELETE FROM account_clans WHERE account_id IN (${placeholders})`, accountIds);
    await queryMaybeAdmin(connection, `DELETE FROM accounts WHERE id IN (${placeholders})`, accountIds);
  }

  await queryMaybeAdmin(connection, "DELETE FROM account_clans WHERE clan_id = ?", [clanId]);
  // Xóa dòng họ là xóa cứng: không đưa vào kho lưu trữ, đồng thời dọn cả bản ghi lưu trữ cũ của dòng họ.
  await queryMaybeAdmin(connection, "DELETE FROM archived_members WHERE clan_id = ?", [clanId]);
  await queryMaybeAdmin(connection, "DELETE FROM manager_tasks WHERE clan_id = ?", [clanId]);
  await connection.query("DELETE FROM clans WHERE id = ?", [clanId]);
}

module.exports = {
  listClans, clanDetails, tasksForClan, nameExists, insertClan, findClan, accountsLinkedToClan, deleteClan,
};
