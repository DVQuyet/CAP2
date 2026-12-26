// Đọc dữ liệu cho "Thống kê dòng họ". Lọc người như cây gia phả: bỏ người đã lưu trữ và tài khoản chưa duyệt.
// Chỉ lấy cột cần để đếm: không đọc tên, SĐT, email, địa chỉ.
const { db, ACTIVE_TREE_MEMBER_WHERE_SQL, ARCHIVED_MEMBER_JOIN_SQL } = require('../manager/common.service');

const findPeople = async (clanId) => {
    const [rows] = await db.query(
        `SELECT p.id, p.gender, p.generation, p.branch, p.birth_date, p.birth_date_precision, p.death_date, p.death_date_precision,
                p.death_anniversary_lunar, p.is_living, p.hometown, p.avatar_url, p.avatar_media_id
         FROM people p
         LEFT JOIN accounts a ON a.person_id = p.id
         ${ARCHIVED_MEMBER_JOIN_SQL}
         WHERE p.clan_id = ? ${ACTIVE_TREE_MEMBER_WHERE_SQL}`,
        [clanId]
    );
    // Một người có hai tài khoản thì JOIN ra hai dòng: giữ một.
    return [...new Map(rows.map((row) => [Number(row.id), row])).values()];
};

// executor: kết nối người gọi đang giữ (nếu có), để không mượn thêm kết nối từ pool.
const findFamilies = async (clanId, executor = db) => {
    const [rows] = await executor.query('SELECT id, father_id, mother_id, visibility FROM families WHERE clan_id = ?', [clanId]);
    return rows;
};

const findChildLinks = async (clanId, executor = db) => {
    const [rows] = await executor.query(
        'SELECT c.family_id, c.person_id FROM families f INNER JOIN children c ON c.family_id = f.id WHERE f.clan_id = ?',
        [clanId]
    );
    return rows;
};

const findClanName = async (clanId) => {
    const [rows] = await db.query('SELECT clan_name FROM clans WHERE id = ? LIMIT 1', [clanId]);
    return rows[0]?.clan_name || '';
};

module.exports = { findPeople, findFamilies, findChildLinks, findClanName };
