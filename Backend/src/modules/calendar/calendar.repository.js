const db = require('../../config/db');

// Tên dòng họ để đặt tên lịch khi tải về; không tìm thấy thì trả chuỗi rỗng.
async function findClanName(clanId) {
  const [rows] = await db.query('SELECT clan_name FROM clans WHERE id = ? LIMIT 1', [clanId]);
  return rows?.[0]?.clan_name || '';
}

module.exports = { findClanName };
