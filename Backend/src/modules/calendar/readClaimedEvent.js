const { findEvent } = require('./calendar.repository');
const { releaseReminder } = require('./calendarReminder.repository');
const { toIsoDate } = require('./lunarConversion');

// Ngày của lần lặp được tính trước khi giành quyền. Nếu dữ liệu dùng để tính đã đổi,
// để lượt sau xét lại hạn nhắc. Các sửa đổi nội dung và phạm vi có hiệu lực ngay.
async function readClaimedEvent(event) {
  const current = await findEvent(event.id);
  if (!current) return null;
  const scheduleChanged = current.clan_id !== event.clan_id
    || toIsoDate(current.event_date) !== toIsoDate(event.event_date)
    || current.reminder_days !== event.reminder_days
    || current.repeat_yearly !== event.repeat_yearly
    || (event.occurrence && (current.type !== event.type || current.person_id !== event.person_id));
  if (scheduleChanged) {
    await releaseReminder(event.id);
    return null;
  }
  return event.occurrence ? { ...current, event_date: event.occurrence } : current;
}

module.exports = { readClaimedEvent };
