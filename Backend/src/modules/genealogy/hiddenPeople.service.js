// Bỏ khỏi một danh sách những dòng nói về người bị ẩn trên cây với thành viên thường (families.visibility = 'managers').
const { MEMBER } = require('../../config/permissions');
const { applyFamilyVisibility, canSeeSensitiveRelations } = require('./treeVisibility');
const { findFamilies, findChildLinks } = require('./clanStats.repository');

// personOf trả id người của dòng, hoặc null nếu dòng không cần xét. held: kết nối người gọi đang giữ, đọc luôn trên đó.
async function withoutHiddenPeople(clanId, user, rows, personOf, held = undefined) {
    if (canSeeSensitiveRelations(user) || !rows.some(personOf)) return rows;
    const families = await findFamilies(clanId, held);
    if (!families.some((family) => family.visibility === 'managers')) return rows;
    const children = await findChildLinks(clanId, held);
    const people = rows.map((row) => ({ id: personOf(row), row }));
    return applyFamilyVisibility({ people, families, children }, user).people.map(({ row }) => row);
}

// Id những người trong họ bị ẩn trên cây với thành viên thường.
async function hiddenPersonIds(clanId) {
    const families = await findFamilies(clanId);
    const hidden = families.filter((family) => family.visibility === 'managers');
    if (!hidden.length) return new Set();
    const ids = [...new Set(hidden.flatMap((family) => [family.father_id, family.mother_id]).filter(Boolean).map(Number))];
    const children = await findChildLinks(clanId);
    const { people } = applyFamilyVisibility({ people: ids.map((id) => ({ id })), families, children }, { role_name: MEMBER });
    const visible = new Set(people.map(({ id }) => id));
    return new Set(ids.filter((id) => !visible.has(id)));
}

// Điều kiện SQL: người (bí danh p) chưa bị chuyển vào kho lưu trữ.
const NOT_ARCHIVED_SQL = `NOT EXISTS (
    SELECT 1 FROM archived_members am WHERE CAST(JSON_UNQUOTE(JSON_EXTRACT(am.person_json, '$.id')) AS UNSIGNED) = p.id)`;

module.exports = { withoutHiddenPeople, hiddenPersonIds, NOT_ARCHIVED_SQL };
