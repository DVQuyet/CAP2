// Bỏ khỏi một danh sách những dòng nói về người bị ẩn trên cây với thành viên thường (families.visibility = 'managers').
const { applyFamilyVisibility, canSeeSensitiveRelations } = require('./treeVisibility');
const { findFamilies, findChildLinks } = require('./clanStats.repository');

// personOf trả id người của dòng, hoặc null nếu dòng không cần xét.
async function withoutHiddenPeople(clanId, user, rows, personOf) {
    if (canSeeSensitiveRelations(user) || !rows.some(personOf)) return rows;
    const families = await findFamilies(clanId);
    if (!families.some((family) => family.visibility === 'managers')) return rows;
    const children = await findChildLinks(clanId);
    const people = rows.map((row) => ({ id: personOf(row), row }));
    return applyFamilyVisibility({ people, families, children }, user).people.map(({ row }) => row);
}

// Điều kiện SQL: người (bí danh p) chưa bị chuyển vào kho lưu trữ.
const NOT_ARCHIVED_SQL = `NOT EXISTS (
    SELECT 1 FROM archived_members am WHERE CAST(JSON_UNQUOTE(JSON_EXTRACT(am.person_json, '$.id')) AS UNSIGNED) = p.id)`;

module.exports = { withoutHiddenPeople, NOT_ARCHIVED_SQL };
