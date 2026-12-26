// Kết quả kiểm quan hệ trả cho thành viên dùng khóa sửa tạm. Phép kiểm chạy trên cả cây nên có thể nêu tên, ngày sinh của
// người bị ẩn với họ (families.visibility = 'managers'): bỏ các mục đó, theo cùng bộ lọc với trang cây.
const { applyFamilyVisibility } = require('./treeVisibility');
const { findChildLinks, findFamilies } = require('./clanStats.repository');

const NEUTRAL_MESSAGE = 'Thông tin chưa khớp với dữ liệu gia phả. Vui lòng kiểm tra lại hoặc nhờ quản lý dòng họ sửa.';

// payload: thân phản hồi lỗi (relationResultPayload) hoặc phần thêm khi lưu xong (successExtras).
async function hideFromLimitedEditor(clanId, user, payload) {
    const lists = ['issues', 'notices'].filter((key) => payload[key]?.length);
    const changes = payload.generation_changes || [];
    if (!lists.length && !changes.length) return payload;
    const families = await findFamilies(clanId);
    const hiddenFamilies = new Map(families.filter((row) => row.visibility === 'managers').map((row) => [Number(row.id), row]));
    if (!hiddenFamilies.size) return payload;

    const ids = [...lists.flatMap((key) => payload[key].flatMap((issue) => issue.person_ids)), ...changes.map((row) => row.person_id)];
    const people = [...new Set(ids.map(Number))].map((id) => ({ id }));
    const scoped = applyFamilyVisibility({ people, families, children: await findChildLinks(clanId) }, user);
    const visible = new Set(scoped.people.map(({ id }) => id));
    const canShow = (issue) => {
        const persons = issue.person_ids.map(Number);
        const family = hiddenFamilies.get(Number(issue.family_id));
        const namesCouple = family && [family.father_id, family.mother_id].every((id) => persons.includes(Number(id)));
        return !namesCouple && persons.every((id) => visible.has(id));
    };

    const next = { ...payload };
    for (const key of lists) next[key] = payload[key].filter(canShow);
    if (payload.generation_changes) next.generation_changes = changes.filter((row) => visible.has(Number(row.person_id)));
    if (payload.issues && next.issues.length < payload.issues.length) {
        next.code = next.issues[0]?.code || 'RELATION_VALIDATION_ERROR';
        next.message = next.issues.map((issue) => issue.message).join('\n') || NEUTRAL_MESSAGE;
    }
    return next;
}

module.exports = { hideFromLimitedEditor };
