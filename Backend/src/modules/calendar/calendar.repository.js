const db = require('../../config/db');
const { eventStatusSql, eventStatusParams } = require('../../shared/utils/eventStatus');
const { ARCHIVED_MEMBER_JOIN_SQL, ACTIVE_TREE_MEMBER_WHERE_SQL } = require('../manager/common.service');

// ---- Dòng họ của người gọi ----
async function findUserContext(accountId) {
  const [rows] = await db.query(
    `
    SELECT
      a.id AS account_id,
      a.email AS account_email,
      a.role_id,
      a.status,
      a.person_id,
      p.display_name,
      p.first_name,
      p.middle_name,
      p.surname,
      p.clan_id
    FROM accounts a
    LEFT JOIN people p ON p.id = a.person_id
    WHERE a.id = ?
    LIMIT 1
    `,
    [accountId]
  );
  return rows[0] || null;
}

async function findFirstClanId() {
  const [rows] = await db.query('SELECT id FROM clans ORDER BY id ASC LIMIT 1');
  return rows[0]?.id || null;
}

// Bảng account_clans có thể chưa có ở DB cũ: coi như không có liên kết.
async function findMembershipClanId(accountId) {
  try {
    const [rows] = await db.query(
      `
      SELECT clan_id
      FROM account_clans
      WHERE account_id = ? AND status = 'active'
      ORDER BY id ASC
      LIMIT 1
      `,
      [accountId]
    );
    return rows[0]?.clan_id || null;
  } catch (error) {
    if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
    return null;
  }
}

// Tên dòng họ để đặt tên lịch khi tải về; không tìm thấy thì trả chuỗi rỗng.
async function findClanName(clanId) {
  const [rows] = await db.query('SELECT clan_name FROM clans WHERE id = ? LIMIT 1', [clanId]);
  return rows?.[0]?.clan_name || '';
}

async function personInClan(personId, clanId) {
  const [rows] = await db.query('SELECT id FROM people WHERE id = ? AND clan_id = ? LIMIT 1', [personId, clanId]);
  return rows.length > 0;
}

// ---- Lịch do người dùng tạo (calendar_events) ----
// withRecurrence: DB đã có cột lặp hằng năm. Sự kiện lặp có ngày gốc trước `from` vẫn phải được lấy để sinh bản cho năm đang xem.
async function listVisibleEvents({ clanId, from, to, accountId, withRecurrence }) {
  const [rows] = await db.query(
    `
    SELECT
      e.*,
      a.email AS creator_email,
      COALESCE(NULLIF(p.display_name, ''), CONCAT_WS(' ', p.surname, p.middle_name, p.first_name), a.email) AS creator_name
    FROM calendar_events e
    LEFT JOIN accounts a ON a.id = e.creator_account_id
    LEFT JOIN people p ON p.id = a.person_id
    WHERE e.clan_id = ?
      AND ${withRecurrence ? '(e.event_date BETWEEN ? AND ? OR (e.repeat_yearly = 1 AND e.event_date < ?))' : 'e.event_date BETWEEN ? AND ?'}
      AND (COALESCE(e.visibility, 'global') = 'global' OR e.creator_account_id = ?)
    ORDER BY e.event_date ASC, e.event_time ASC, e.id ASC
    `,
    withRecurrence ? [clanId, from, to, from, accountId] : [clanId, from, to, accountId]
  );
  return rows;
}

async function findEvent(eventId) {
  const [rows] = await db.query('SELECT * FROM calendar_events WHERE id = ? LIMIT 1', [eventId]);
  return rows[0];
}

async function findEventInClan(eventId, clanId) {
  const [rows] = await db.query('SELECT * FROM calendar_events WHERE id = ? AND clan_id = ? LIMIT 1', [eventId, clanId]);
  return rows[0];
}

// withPersonLink: DB đã có cột person_id, repeat_yearly.
async function insertEvent(event, withPersonLink) {
  const columns = ['clan_id', 'creator_account_id', 'title', 'event_date', 'event_time', 'type', 'note', 'visibility', 'reminder_days'];
  if (withPersonLink) columns.push('person_id', 'repeat_yearly');
  const [result] = await db.query(
    `
    INSERT INTO calendar_events
      (${columns.join(', ')})
    VALUES (${columns.map(() => '?').join(', ')})
    `,
    columns.map((column) => event[column])
  );
  return result.insertId;
}

async function updateEvent(eventId, event, { resetReminder, withPersonLink }) {
  await db.query(
    `
    UPDATE calendar_events
    SET title = ?, event_date = ?, event_time = ?, type = ?, note = ?, visibility = ?, reminder_days = ?,
        reminder_sent_at = CASE WHEN ? THEN NULL ELSE reminder_sent_at END,
        email_sent_at = CASE WHEN ? THEN NULL ELSE email_sent_at END${withPersonLink ? ', person_id = ?, repeat_yearly = ?' : ''}
    WHERE id = ?
    `,
    [event.title, event.event_date, event.event_time, event.type, event.note, event.visibility, event.reminder_days, resetReminder, resetReminder,
      ...(withPersonLink ? [event.person_id, event.repeat_yearly] : []), eventId]
  );
}

async function deleteEvent(eventId) {
  await db.query('DELETE FROM calendar_events WHERE id = ?', [eventId]);
}

// ---- Sự kiện dòng họ do quản lý tạo (events) ----
async function listManagerEvents({ clanId, from, to, today }) {
  const [rows] = await db.query(
    `
    SELECT
      e.id,
      e.clan_id,
      e.title,
      e.description,
      COALESCE(e.start_date, e.event_date) AS start_date,
      COALESCE(e.end_date, e.start_date, e.event_date) AS end_date,
      ${eventStatusSql} AS status
    FROM events e
    WHERE e.clan_id = ?
      AND COALESCE(e.start_date, e.event_date) IS NOT NULL
      AND COALESCE(e.end_date, e.start_date, e.event_date) >= ?
      AND COALESCE(e.start_date, e.event_date) <= ?
    ORDER BY COALESCE(e.start_date, e.event_date) ASC, e.id ASC
    `,
    [...eventStatusParams(today), clanId, from, to]
  );
  return rows;
}

// ---- Người có sinh nhật hoặc ngày giỗ tính được ----
// Lọc người như cây gia phả: bỏ người đã lưu trữ và người có tài khoản chưa duyệt.
// Ngày giỗ âm lịch (death_anniversary_lunar) được ưu tiên: gia phả xưa thường chỉ ghi ngày giỗ, không ghi ngày mất dương lịch.
// Ngày chỉ biết năm/ước lượng (lưu dạng 01-01) không được dùng để sinh sinh nhật/ngày giỗ giả.
async function listAnniversaryPeople(clanId, personIds = []) {
  const [people] = await db.query(
    `
    SELECT id, display_name, surname, middle_name, first_name, birth_date, death_date, is_living,
           birth_date_precision, death_date_precision, death_anniversary_lunar
    FROM people
    WHERE clan_id = ?
      AND id IN (
        SELECT p.id FROM people p
        LEFT JOIN accounts a ON a.person_id = p.id
        ${ARCHIVED_MEMBER_JOIN_SQL}
        WHERE p.clan_id = ? ${ACTIVE_TREE_MEMBER_WHERE_SQL}
      )${personIds.length ? ` AND id IN (${personIds.map(() => '?').join(',')})` : ''}
      AND (
        (is_living = 1 AND birth_date IS NOT NULL AND birth_date_precision = 'exact')
        OR ((is_living = 0 OR is_living IS NULL OR death_date IS NOT NULL)
            AND ((death_date IS NOT NULL AND death_date_precision = 'exact') OR death_anniversary_lunar IS NOT NULL))
      )
    ORDER BY display_name ASC, id ASC
    `,
    [clanId, clanId, ...personIds]
  );
  return people;
}

module.exports = {
  findUserContext, findFirstClanId, findMembershipClanId, findClanName, personInClan,
  listVisibleEvents, findEvent, findEventInClan, insertEvent, updateEvent, deleteEvent,
  listManagerEvents, listAnniversaryPeople,
};
