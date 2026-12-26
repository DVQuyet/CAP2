const { toIsoDate } = require('./lunarConversion');
const { addDays } = require('./reminderOccurrence');
const repository = require('./calendar.repository');

// Sự kiện dòng họ do quản lý tạo (bảng events) hiện trên lịch: mỗi ngày của sự kiện một dòng, chỉ xem.
const toCalendarDay = (row, date) => ({
  id: `manager-event-${row.id}-${date}`,
  manager_event_id: row.id,
  clan_id: row.clan_id,
  creator_account_id: null,
  creator_name: 'Dòng họ',
  title: row.title,
  date,
  event_date: date,
  start_date: toIsoDate(row.start_date),
  end_date: toIsoDate(row.end_date),
  time: '',
  event_time: '',
  type: 'manager_event',
  note: row.description || '',
  description: row.description || '',
  visibility: 'global',
  scope: 'global',
  is_global: true,
  source: 'manager_event',
  status: row.status || 'upcoming',
  can_edit: false,
  can_delete: false,
  reminder_days: null,
  reminder_sent_at: null,
  email_sent_at: null,
  created_at: null,
  updated_at: null,
});

const buildManagerEventsForCalendar = async ({ clanId, from, to, today }) => {
  if (!clanId || !from || !to) return [];
  const rows = await repository.listManagerEvents({ clanId, from, to, today });
  const events = [];

  for (const row of rows) {
    const start = toIsoDate(row.start_date);
    const end = toIsoDate(row.end_date) || start;
    if (!start || !end) continue;

    // Chỉ đi qua phần nằm trong khoảng xem: sự kiện ghi nhầm kéo dài hàng trăm năm không làm chậm máy chủ.
    let current = start < from ? from : start;
    while (current <= end && current <= to) {
      events.push(toCalendarDay(row, current));
      if (current === end || current === to) break;
      current = addDays(current, 1);
    }
  }

  return events;
};

module.exports = { buildManagerEventsForCalendar };
