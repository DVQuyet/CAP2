const db = require("../../config/db");
const { vietnamParts, vietnamMidnight } = require("../../shared/utils/vietnamDate");
const { isoFromParts } = require("../../shared/utils/isoCalendar");

async function availableTables() {
  const [rows] = await db.query(`
    SELECT TABLE_NAME AS name FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('media_files', 'plans', 'subscriptions')
  `);
  return new Set(rows.map(row => row.name));
}

async function totals(hasMediaFiles) {
  const media = hasMediaFiles ? 'media_files' : "posts WHERE image_url IS NOT NULL AND image_url != ''";
  const [[row]] = await db.query(`
    SELECT (SELECT COUNT(*) FROM accounts) AS total_accounts,
           (SELECT COUNT(*) FROM people) AS total_members,
           (SELECT COUNT(*) FROM clans) AS total_clans,
           (SELECT COUNT(*) FROM events) AS total_events,
           (SELECT COUNT(*) FROM ${media}) AS total_media
  `);
  return row;
}

// Mốc đầu của biểu đồ 12 tháng (đầu tháng của 11 tháng trước) theo giờ Việt Nam, truyền bằng tham số.
// Việc gom theo tháng vẫn dùng DATE_FORMAT(created_at) theo giờ phiên DB.
async function activity(now = new Date()) {
  const { year, month } = vietnamParts(now);
  const start = vietnamMidnight(isoFromParts(year, month - 11, 1));
  const [monthlyAccountRows] = await db.query(`
    SELECT DATE_FORMAT(a.created_at, '%Y-%m') AS month_key,
           COUNT(*) AS total
    FROM accounts a
    WHERE a.created_at >= FROM_UNIXTIME(?)
    GROUP BY month_key
    ORDER BY month_key ASC
  `, [start]);

  const [monthlyClanRows] = await db.query(`
    SELECT DATE_FORMAT(c.created_at, '%Y-%m') AS month_key,
           COUNT(*) AS total
    FROM clans c
    WHERE c.created_at >= FROM_UNIXTIME(?)
    GROUP BY month_key
    ORDER BY month_key ASC
  `, [start]);

  const [top_clans_by_members] = await db.query(`
    SELECT
      c.id AS clan_id,
      c.clan_name,
      COUNT(p.id) AS member_count
    FROM clans c
    LEFT JOIN people p ON p.clan_id = c.id
    GROUP BY c.id, c.clan_name
    ORDER BY member_count DESC, c.clan_name ASC
    LIMIT 8
  `);
  return { monthlyAccountRows, monthlyClanRows, top_clans_by_members };
}

async function plans() {
  const [planRows] = await db.query(`
    SELECT
      COALESCE(pl.name, 'Chưa có gói') AS plan_name,
      COALESCE(pl.code, 'none') AS plan_code,
      COUNT(c.id) AS total
    FROM clans c
    LEFT JOIN subscriptions s ON s.clan_id = c.id
    LEFT JOIN plans pl ON pl.id = s.plan_id
    GROUP BY plan_name, plan_code
    ORDER BY total DESC, plan_name ASC
  `);
  const [alertRows] = await db.query(`
    SELECT
      c.id AS clan_id,
      c.clan_name,
      pl.name AS plan_name,
      pl.code AS plan_code,
      pl.person_limit,
      pl.account_limit,
      COUNT(DISTINCT p.id) AS current_people,
      COUNT(DISTINCT CASE WHEN a.status = 'active' THEN a.id END) AS current_accounts,
      ROUND((COUNT(DISTINCT p.id) / NULLIF(pl.person_limit, 0)) * 100) AS people_usage_percent,
      ROUND((COUNT(DISTINCT CASE WHEN a.status = 'active' THEN a.id END) / NULLIF(pl.account_limit, 0)) * 100) AS account_usage_percent
    FROM clans c
    INNER JOIN subscriptions s ON s.clan_id = c.id
    INNER JOIN plans pl ON pl.id = s.plan_id
    LEFT JOIN people p ON p.clan_id = c.id
    LEFT JOIN accounts a ON a.person_id = p.id
    WHERE pl.person_limit > 0 OR pl.account_limit > 0
    GROUP BY c.id, c.clan_name, pl.name, pl.code, pl.person_limit, pl.account_limit
    HAVING COALESCE(people_usage_percent, 0) >= 80
        OR COALESCE(account_usage_percent, 0) >= 80
    ORDER BY GREATEST(COALESCE(people_usage_percent, 0), COALESCE(account_usage_percent, 0)) DESC
    LIMIT 10
  `);
  return { planRows, alertRows };
}

module.exports = { availableTables, totals, activity, plans };
