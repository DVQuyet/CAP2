const { db, ARCHIVED_MEMBER_JOIN_SQL, ACTIVE_TREE_MEMBER_WHERE_SQL } = require('../manager/common.service');

// Chỉ lấy các trường dùng để đối chiếu, bỏ hồ sơ đã lưu trữ hoặc chưa hoạt động.
async function loadActivePeople(clanId, conn = db) {
    const [rows] = await conn.query(`
        SELECT DISTINCT p.id, p.display_name, p.surname, p.middle_name, p.first_name, p.gender,
               p.birth_date, p.birth_date_precision, p.death_date, p.death_date_precision
        FROM people p
        LEFT JOIN accounts a ON a.person_id = p.id
        ${ARCHIVED_MEMBER_JOIN_SQL}
        WHERE p.clan_id = ? ${ACTIVE_TREE_MEMBER_WHERE_SQL}
        ORDER BY p.id`, [clanId]);
    return rows;
}

module.exports = { loadActivePeople };
