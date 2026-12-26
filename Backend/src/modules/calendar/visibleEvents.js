// Lịch của thành viên thường không được kể người bị ẩn trên cây (families.visibility = 'managers'): bỏ sinh nhật, giỗ và
// lịch gắn với những người đó. Lịch không gắn ai, hoặc do chính người xem tạo, thì giữ.
const { withoutHiddenPeople } = require('../genealogy/hiddenPeople.service');

const visibleEvents = (clanId, user, events) => withoutHiddenPeople(clanId, user, events,
    (event) => (Number(event.creator_account_id) === Number(user.id) ? null : event.person_id));

module.exports = { visibleEvents };
