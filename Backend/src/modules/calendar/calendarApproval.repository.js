const db = require('../../config/db');

// Truy vấn cho việc duyệt sự kiện chung (cột approval_status, rejection_reason: migration 2026_12_26_calendar_events_approval.sql).

async function setApproval(eventId, status, reason = null) {
  await db.query('UPDATE calendar_events SET approval_status = ?, rejection_reason = ? WHERE id = ?', [status, reason, eventId]);
}

async function listPending(clanId) {
  const [rows] = await db.query(
    `
    SELECT
      e.*,
      a.email AS creator_email,
      COALESCE(NULLIF(p.display_name, ''), CONCAT_WS(' ', p.surname, p.middle_name, p.first_name)) AS creator_name
    FROM calendar_events e
    LEFT JOIN accounts a ON a.id = e.creator_account_id
    LEFT JOIN people p ON p.id = a.person_id
    WHERE e.clan_id = ? AND e.approval_status = 'pending'
    ORDER BY e.event_date ASC, e.id ASC
    LIMIT 200
    `,
    [clanId]
  );
  return rows;
}

// Điều kiện approval_status = 'pending' nằm ngay trong UPDATE: hai quản lý cùng bấm thì chỉ một người xử lý được.
// Duyệt: thành lịch chung và bỏ dấu đã nhắc (lúc chờ duyệt chỉ nhắc người tạo) để cả họ nhận nhắc.
async function approvePending(eventId, clanId) {
  const [result] = await db.query(
    `UPDATE calendar_events
    SET visibility = 'global', approval_status = 'approved', rejection_reason = NULL, reminder_sent_at = NULL, email_sent_at = NULL
    WHERE id = ? AND clan_id = ? AND approval_status = 'pending'`,
    [eventId, clanId]
  );
  return Boolean(result?.affectedRows);
}

async function rejectPending(eventId, clanId, reason) {
  const [result] = await db.query(
    `UPDATE calendar_events SET approval_status = 'rejected', rejection_reason = ?
    WHERE id = ? AND clan_id = ? AND approval_status = 'pending'`,
    [reason, eventId, clanId]
  );
  return Boolean(result?.affectedRows);
}

module.exports = { setApproval, listPending, approvePending, rejectPending };
