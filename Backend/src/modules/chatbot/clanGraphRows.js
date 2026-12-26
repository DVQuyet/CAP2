// Dữ liệu thô để dựng đồ thị dòng họ (relationshipEngine.loadClanGraph), chưa lọc theo quyền người xem.
const db = require('../../config/db');
const { ACTIVE_TREE_MEMBER_WHERE_SQL, ARCHIVED_MEMBER_JOIN_SQL } = require('../manager/common.service');
const { ensureArchivedMembersTable } = require('../manager/archive.service');
const { queryPeopleWithHistory } = require('./peopleHistoryQuery');

// Đúng điều kiện của truy vấn cây: bỏ người đã chuyển vào kho lưu trữ và hồ sơ của tài khoản chưa duyệt.
const peopleSql = (historicalFields) => `
    SELECT p.id, p.clan_id, p.display_name, p.surname, p.middle_name, p.first_name,
           p.gender, p.generation, p.branch, p.birth_date, p.death_date, p.is_living, p.display_order${historicalFields}
    FROM people p LEFT JOIN accounts a ON a.person_id = p.id
    ${ARCHIVED_MEMBER_JOIN_SQL}
    WHERE p.clan_id = ? ${ACTIVE_TREE_MEMBER_WHERE_SQL}
    GROUP BY p.id`;

async function readClanRows(clanId) {
    await ensureArchivedMembersTable();
    const [people] = await queryPeopleWithHistory(peopleSql, [clanId], 'p.');
    const [families] = await db.query('SELECT * FROM families WHERE clan_id = ?', [clanId]);
    const familyIds = families.map((family) => Number(family.id)).filter((id) => Number.isFinite(id));
    if (!familyIds.length) return { people, families, children: [] };
    const [children] = await db.query(
        `SELECT * FROM children WHERE family_id IN (${familyIds.map(() => '?').join(',')})`,
        familyIds
    );
    return { people, families, children };
}

module.exports = { readClanRows };
