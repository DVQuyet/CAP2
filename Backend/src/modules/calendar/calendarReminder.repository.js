const db = require('../../config/db');
const { insertRows } = require('../genealogy/relationBatch.repository');

// Truy vấn cho nhắc lịch: sự kiện tới hạn, giành quyền gửi, người nhận.

async function listClanRecipients(clanId) {
  const [rows] = await db.query(
    `
    SELECT
      a.id AS account_id, a.role_id,
      a.email,
      p.id AS person_id,
      COALESCE(NULLIF(p.display_name, ''), CONCAT_WS(' ', p.surname, p.middle_name, p.first_name), a.email) AS display_name
    FROM accounts a
    INNER JOIN people p ON p.id = a.person_id
    WHERE p.clan_id = ?
      AND a.status = 'active'
      AND a.role_id IN (1, 2, 3)
    ORDER BY a.role_id ASC, p.display_name ASC, a.id ASC
    `,
    [clanId]
  );
  return rows;
}

async function listCreatorRecipient(accountId) {
  const [rows] = await db.query(
    `
    SELECT
      a.id AS account_id,
      a.email,
      p.id AS person_id,
      COALESCE(NULLIF(p.display_name, ''), CONCAT_WS(' ', p.surname, p.middle_name, p.first_name), a.email) AS display_name
    FROM accounts a
    LEFT JOIN people p ON p.id = a.person_id
    WHERE a.id = ? AND a.status = 'active'
    LIMIT 1
    `,
    [accountId]
  );
  return rows;
}

// Giành quyền gửi bằng một UPDATE có điều kiện: nhiều tiến trình cùng quét thì chỉ một bên gửi, tránh trùng.
// windowStartSeconds (sự kiện lặp): lần nhắc trước thời điểm này thuộc về năm trước nên vẫn được giành.
// Không ghi dấu sớm hơn thời điểm đó: đồng hồ DB chậm hơn Node lúc nửa đêm sẽ khiến lần quét sau gửi trùng.
async function claimReminder(eventId, windowStartSeconds = null) {
  const start = windowStartSeconds;
  const [claim] = await db.query(
    `UPDATE calendar_events SET reminder_sent_at = ${start ? 'GREATEST(NOW(), FROM_UNIXTIME(?))' : 'NOW()'} WHERE id = ? AND ${start ? '(reminder_sent_at IS NULL OR reminder_sent_at < FROM_UNIXTIME(?))' : 'reminder_sent_at IS NULL'}`,
    start ? [start, eventId, start] : [eventId]
  );
  return Boolean(claim.affectedRows);
}

async function releaseReminder(eventId) {
  await db.query('UPDATE calendar_events SET reminder_sent_at = NULL WHERE id = ?', [eventId]);
}

async function markEmailSent(eventId) {
  await db.query('UPDATE calendar_events SET email_sent_at = NOW() WHERE id = ?', [eventId]);
}

// Một câu INSERT cho cả nhóm: lỗi thì không dòng nào được ghi.
async function insertReminderNotifications(notices) {
  await insertRows(db,
    'INSERT INTO notifications (receiver_account_id, receiver_person_id, type, title, message, link_url)',
    notices.map((notice) => [notice.receiverAccountId, notice.receiverPersonId || null, notice.type, notice.title, notice.message, notice.linkUrl]));
}

// clanId = null: mọi dòng họ.
async function listDueEvents({ clanId, today, earliest }) {
  const [events] = await db.query(
    `SELECT * FROM calendar_events
    WHERE reminder_sent_at IS NULL${clanId == null ? '' : ' AND clan_id = ?'}
      AND DATE_SUB(event_date, INTERVAL reminder_days DAY) <= ?
      AND event_date >= ?
    ORDER BY event_date ASC, id ASC
    LIMIT 50`,
    [clanId, today, earliest].filter((value) => value != null)
  );
  return events;
}

// Sự kiện lặp hằng năm có ngày gốc trước `before`. eventId: chỉ xét một sự kiện.
// Chỉ lấy các cột để tính lần lặp và so lại sau khi giành quyền: lượt quét 5 phút một lần đi qua mọi lịch lặp,
// còn tiêu đề, ghi chú thì readClaimedEvent đọc lại cho đúng lịch sắp gửi.
async function listRecurringEvents({ before, clanId, eventId }) {
  const [events] = await db.query(
    `SELECT id, clan_id, event_date, type, person_id, reminder_days, repeat_yearly, UNIX_TIMESTAMP(reminder_sent_at) AS sent_seconds
    FROM calendar_events
    WHERE repeat_yearly = 1
      AND event_date < ?${clanId == null ? '' : ' AND clan_id = ?'}${eventId == null ? '' : ' AND id = ?'}
    ORDER BY id ASC`,
    [before, clanId, eventId].filter((value) => value != null)
  );
  return events;
}

module.exports = {
  listClanRecipients, listCreatorRecipient, claimReminder, releaseReminder, markEmailSent, insertReminderNotifications,
  listDueEvents, listRecurringEvents,
};
