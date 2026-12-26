// Đọc thêm vài cột hồ sơ mà đồ thị quan hệ không mang (quê quán, ảnh...) cho đúng những người đã được phép thấy.
// Một truy vấn, luôn lọc theo clan_id và danh sách id. Không dùng cho cột liên hệ (SĐT, email, địa chỉ).
const db = require('../../config/db');

const ALLOWED = new Set(['hometown', 'avatar_url', 'avatar_media_id']);

async function loadPeopleFields(clanId, ids, columns) {
    const refused = columns.filter((column) => !ALLOWED.has(column));
    if (refused.length) throw new Error(`peopleFields: cột không được phép ${refused.join(', ')}`);
    if (!ids.length) return new Map();
    const [rows] = await db.query(`SELECT id, ${columns.join(', ')} FROM people WHERE clan_id = ? AND id IN (${ids.map(() => '?').join(',')})`, [clanId, ...ids]);
    return new Map(rows.map((row) => [Number(row.id), row]));
}

module.exports = { loadPeopleFields };
