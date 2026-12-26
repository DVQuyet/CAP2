// Lịch của thành viên thường không được kể người bị ẩn trên cây (families.visibility = 'managers'): bỏ sinh nhật, giỗ và
// lịch gắn với những người đó. Lịch không gắn ai, hoặc do chính người xem tạo, thì giữ.
const { applyFamilyVisibility, canSeeSensitiveRelations } = require('../genealogy/treeVisibility');
const { findFamilies, findChildLinks } = require('../genealogy/clanStats.repository');

async function visibleEvents(clanId, user, events) {
    const personOf = (event) => (Number(event.creator_account_id) === Number(user.id) ? null : event.person_id);
    if (canSeeSensitiveRelations(user) || !events.some(personOf)) return events;
    const families = await findFamilies(clanId);
    if (!families.some((family) => family.visibility === 'managers')) return events;
    const children = await findChildLinks(clanId);
    const people = events.map((event) => ({ id: personOf(event), event }));
    return applyFamilyVisibility({ people, families, children }, user).people.map(({ event }) => event);
}

module.exports = { visibleEvents };
