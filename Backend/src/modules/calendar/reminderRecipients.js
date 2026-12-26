const repository = require('./calendarReminder.repository');
const { visibleEvents } = require('./visibleEvents');

// Lịch chung nhắc cả dòng họ, lịch cá nhân chỉ nhắc người tạo.
async function getEventRecipients(event) {
  if (event.visibility !== 'global') return repository.listCreatorRecipient(event.creator_account_id);
  if (!event.clan_id) return [];
  const recipients = await repository.listClanRecipients(event.clan_id);
  if (!event.person_id) return recipients;

  // Cùng vai trò và cùng tư cách người tạo thì chỉ cần kiểm một lần cho cả nhóm.
  const allowed = new Map();
  const result = [];
  for (const recipient of recipients) {
    const user = { id: recipient.account_id, role_id: recipient.role_id };
    const key = Number(user.id) === Number(event.creator_account_id) ? 'creator' : user.role_id;
    if (!allowed.has(key)) {
      const visible = await visibleEvents(event.clan_id, user, [event]);
      allowed.set(key, visible.length > 0);
    }
    if (allowed.get(key)) result.push(recipient);
  }
  return result;
}

module.exports = { getEventRecipients };
