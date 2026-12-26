const db = require("../../config/db");

async function getMembers() {
  const [rows] = await db.query(`
    SELECT p.*, a.id AS account_id, a.email AS account_email, a.role_id, a.status AS account_status, c.clan_name
    FROM people p
    LEFT JOIN accounts a ON p.id = a.person_id
    LEFT JOIN clans c ON p.clan_id = c.id
    ORDER BY p.id DESC
  `);
  return rows;
}

async function findPerson(personId, connection) {
  const [rows] = await connection.query(
    "SELECT id, clan_id, display_name, first_name, middle_name, surname FROM people WHERE id = ? LIMIT 1 FOR UPDATE", [personId]
  );
  return rows[0];
}

// Tên cột lấy từ danh sách cố định của service, không lấy từ body.
async function updateColumns(table, id, changes, connection = db) {
  const columns = Object.keys(changes);
  if (!columns.length) return;
  await connection.query(
    `UPDATE ${table} SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`,
    [...columns.map((column) => changes[column]), id]
  );
}

const updateMember = (personId, changes, connection) => updateColumns('people', personId, changes, connection);

async function getEvents() {
  const [rows] = await db.query(`
    SELECT e.*, c.clan_name
    FROM events e
    JOIN clans c ON e.clan_id = c.id
    ORDER BY e.event_date DESC
  `);
  return rows;
}

async function createEvent(clan_id, title, event_date, description) {
  const [result] = await db.query(
    "INSERT INTO events (clan_id, title, event_date, description) VALUES (?, ?, ?, ?)",
    [clan_id, title, event_date, description]
  );
  return result;
}

async function findEvent(eventId) {
  const [rows] = await db.query("SELECT id FROM events WHERE id = ? LIMIT 1", [eventId]);
  return rows[0];
}

// Trang quản trị chỉ có một ô ngày; các trang khác đọc start_date, end_date. Đổi ngày thì dời cả hai, giữ số ngày diễn ra.
// end_date đứng trước vì MySQL gán lần lượt từ trái sang và phép tính cần ngày cũ.
async function updateEvent(eventId, { event_date: date, ...others }) {
  if (date === undefined) return updateColumns('events', eventId, others);
  const columns = Object.keys(others);
  return db.query(
    `UPDATE events SET end_date = DATE_ADD(?, INTERVAL DATEDIFF(end_date, COALESCE(start_date, event_date)) DAY),
      start_date = ?, event_date = ?${columns.map((column) => `, ${column} = ?`).join('')} WHERE id = ?`,
    [date, date, date, ...columns.map((column) => others[column]), eventId]
  );
}

async function deleteEvent(eventId) {
  const [result] = await db.query("DELETE FROM events WHERE id = ?", [eventId]);
  return result.affectedRows > 0;
}

async function getGallery() {
  const [rows] = await db.query(`
    SELECT p.*, c.clan_name, author.display_name AS author_name
    FROM posts p
    LEFT JOIN clans c ON p.clan_id = c.id
    LEFT JOIN accounts a ON p.author_id = a.id
    LEFT JOIN people author ON a.person_id = author.id
    WHERE ((p.image_url IS NOT NULL AND p.image_url != '') OR p.image_media_id IS NOT NULL)
    ORDER BY p.created_at DESC
  `);
  return rows;
}

async function deletePost(postId) {
  const [result] = await db.query("DELETE FROM posts WHERE id = ?", [postId]);
  return result.affectedRows > 0;
}

async function getPostsByClan(clanId) {
  const [rows] = await db.query(`
    SELECT p.*, author.display_name AS author_name
    FROM posts p
    LEFT JOIN accounts a ON p.author_id = a.id
    LEFT JOIN people author ON a.person_id = author.id
    WHERE p.clan_id = ?
    ORDER BY p.created_at DESC
  `, [clanId]);
  return rows;
}

async function findPost(postId) {
  const [rows] = await db.query("SELECT id, clan_id, author_id AS author_account_id FROM posts WHERE id = ? LIMIT 1", [postId]);
  return rows;
}

// Trả false khi bài đã ở đúng trạng thái đó (bấm hai lần, hoặc quản lý vừa xử lý). Lý do từ chối của lần trước không còn đúng.
async function updatePostStatus(postId, status) {
  const [result] = await db.query(
    "UPDATE posts SET status = ?, rejection_reason = NULL WHERE id = ? AND COALESCE(status, '') <> ?", [status, postId, status]
  );
  return result.affectedRows > 0;
}

module.exports = {
  getMembers, findPerson, updateMember, getEvents, createEvent, findEvent, updateEvent, deleteEvent,
  getGallery, deletePost, getPostsByClan, findPost, updatePostStatus,
};
