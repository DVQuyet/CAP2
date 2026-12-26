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

async function findPerson(personId) {
  const [rows] = await db.query("SELECT id, clan_id FROM people WHERE id = ? LIMIT 1", [personId]);
  return rows[0];
}

async function updateMember(personId, data) {
  const sql = `
    UPDATE people
    SET display_name = ?, first_name = ?, middle_name = ?, surname = ?,
        gender = ?, birth_date = ?, hometown = ?, clan_id = ?, generation = ?
    WHERE id = ?
  `;
  await db.query(sql, [
    data.display_name, data.first_name, data.middle_name, data.surname,
    data.gender, data.birth_date, data.hometown, data.clan_id, data.generation,
    personId
  ]);
}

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

async function updateEvent(eventId, title, event_date, description) {
  await db.query(
    "UPDATE events SET title = ?, event_date = ?, description = ? WHERE id = ?",
    [title, event_date, description, eventId]
  );
}

async function deleteEvent(eventId) {
  await db.query("DELETE FROM events WHERE id = ?", [eventId]);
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
  await db.query("DELETE FROM posts WHERE id = ?", [postId]);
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
  const [rows] = await db.query("SELECT id FROM posts WHERE id = ? LIMIT 1", [postId]);
  return rows;
}

async function updatePostStatus(postId, status) {
  await db.query("UPDATE posts SET status = ? WHERE id = ?", [status, postId]);
}

module.exports = {
  getMembers, findPerson, updateMember, getEvents, createEvent, updateEvent, deleteEvent,
  getGallery, deletePost, getPostsByClan, findPost, updatePostStatus,
};
