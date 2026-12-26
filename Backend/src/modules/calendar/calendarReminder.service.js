const { vietnamToday, vietnamMidnight } = require('../../shared/utils/vietnamDate');
const { createNotification, ensureNotificationSchema } = require('../../shared/utils/notifications');
const { batches } = require('../genealogy/relationBatch.repository');
const { sendMail, isSmtpConfigured } = require('../../shared/utils/email');
const { PERSON_EVENT_TYPES } = require('./calendarRecurrence');
const { addDays, nextOccurrence, dueWindowStart } = require('./reminderOccurrence');
const { buildReminderEmail } = require('./reminderEmail');
const { canSendRemindersNow } = require('./reminderSchedule');
const { mapEventRow, toDisplayDate } = require('./calendarEvent.mapper');
const { hasPersonLinkColumns } = require('./calendarSchema');
const { buildYearlyPersonEvents } = require('./personAnniversary.service');
const repository = require('./calendarReminder.repository');
const { getEventRecipients } = require('./reminderRecipients');
const { readClaimedEvent } = require('./readClaimedEvent');

const MAX_REMINDERS_PER_RUN = 50;
const NOTIFICATION_BATCH = 250;
let schedulerStarted = false;

const sendReminderEmail = async ({ recipient, event }) => {
  if (!recipient?.email || !isSmtpConfigured()) return { sent: false, skipped: true };

  const { subject, text, html } = buildReminderEmail({ recipient, event, eventDate: toDisplayDate(event.event_date || event.date) });
  await sendMail({ to: recipient.email, subject, text, html });
  return { sent: true, skipped: false };
};

// Ghi theo nhóm để dòng họ 1.000 người không thành 1.000 câu INSERT. Cả nhóm hỏng thì ghi lại từng người như trước,
// một người lỗi không làm người khác mất thông báo. Trả số thông báo đã ghi.
const saveNotifications = async (notices) => {
  let saved = 0;
  for (const batch of batches(notices, NOTIFICATION_BATCH)) {
    try {
      await ensureNotificationSchema();
      await repository.insertReminderNotifications(batch);
      saved += batch.length;
    } catch (batchError) {
      // Chỉ ghi câu báo lỗi: đối tượng lỗi của mysql2 kèm cả câu INSERT của mọi người nhận.
      console.error('calendar notification batch error:', { size: batch.length, error: batchError.message });
      for (const notice of batch) {
        try {
          await createNotification(notice);
          saved += 1;
        } catch (error) {
          console.error('calendar notification error:', error);
        }
      }
    }
  }
  return saved;
};

const notifyEventRecipients = async (eventRow) => {
  const event = mapEventRow(eventRow);
  const recipients = await getEventRecipients(event);
  const eventDate = toDisplayDate(event.event_date);
  const linkUrl = '/user/calendar';
  const notificationCount = await saveNotifications(recipients.map((recipient) => ({
    receiverAccountId: recipient.account_id,
    receiverPersonId: recipient.person_id,
    type: 'calendar_reminder',
    title: `Nhắc lịch: ${event.title}`,
    message: `${event.title} vào ngày ${eventDate}${event.time ? ` lúc ${event.time}` : ''}.`,
    linkUrl,
  })));
  let emailSent = 0;
  let emailSkipped = 0;
  let emailFailed = 0;

  for (const recipient of recipients) {
    try {
      const emailResult = await sendReminderEmail({ recipient, event });
      if (emailResult.sent) emailSent += 1;
      else emailSkipped += 1;
    } catch (error) {
      emailFailed += 1;
      console.error('calendar email error:', { account_id: recipient.account_id, error: error.message });
    }
  }

  if (recipients.length && notificationCount === 0 && emailSent === 0) {
    throw new Error('Không gửi được nhắc lịch cho người nhận nào.');
  }
  return { notificationCount, emailSent, emailSkipped, emailFailed };
};

// windowStart: ngày bắt đầu khoảng nhắc của lần lặp đang xét (sự kiện lặp). Trả null nếu tiến trình khác đã giành gửi.
const claimAndNotify = async (event, windowStart = null) => {
  if (!(await repository.claimReminder(event.id, windowStart && vietnamMidnight(windowStart)))) return null;

  let result;
  try {
    const current = await readClaimedEvent(event);
    if (!current) return null;
    result = await notifyEventRecipients(current);
  } catch (error) {
    // Gửi thất bại hoàn toàn: trả lại để lần quét sau thử lại.
    await repository.releaseReminder(event.id);
    throw error;
  }

  if (result.emailSent > 0) await repository.markEmailSent(event.id);
  return { event_id: event.id, ...result };
};

// Một lịch gửi lỗi thì ghi log rồi đi tiếp: quyền gửi đã trả lại nên lần quét sau thử lại, các lịch khác không bị chặn.
const tryClaimAndNotify = async (event, windowStart = null) => {
  try {
    return await claimAndNotify(event, windowStart);
  } catch (error) {
    console.error('calendar reminder error:', { event_id: event.id, error: error.message });
    return null;
  }
};

// Ngày giỗ/sinh nhật tự tính của những người gắn với sự kiện lặp, khóa `người|loại`: nhắc đúng ngày đang hiện trên lịch.
const loadAutoDates = async (events, today) => {
  const peopleByClan = new Map();
  for (const event of events) {
    if (!event.person_id || !event.clan_id || !PERSON_EVENT_TYPES.has(event.type)) continue;
    peopleByClan.set(event.clan_id, (peopleByClan.get(event.clan_id) || new Set()).add(event.person_id));
  }
  const dates = new Map();
  for (const [clanId, personIds] of peopleByClan) {
    const autoEvents = await buildYearlyPersonEvents({ clanId, from: addDays(today, -1), to: addDays(today, 400), personIds: [...personIds] });
    for (const auto of autoEvents) {
      const key = `${auto.person_id}|${auto.type}`;
      dates.set(key, [...(dates.get(key) || []), auto.event_date]);
    }
  }
  return dates;
};

// Sự kiện lặp hằng năm có ngày gốc đã qua: nhắc theo lần lặp kế tiếp. eventId: chỉ xét một sự kiện (vừa tạo).
const processRecurringReminders = async ({ today, clanId = null, eventId = null, limit = MAX_REMINDERS_PER_RUN }) => {
  if (limit <= 0 || !(await hasPersonLinkColumns())) return [];
  const events = await repository.listRecurringEvents({ before: addDays(today, -1), clanId, eventId });
  if (!events.length) return [];

  const autoDates = await loadAutoDates(events, today);
  const summary = [];
  for (const event of events) {
    if (summary.length >= limit) break;
    const occurrence = nextOccurrence(event, today, autoDates.get(`${event.person_id}|${event.type}`));
    const sentOn = event.sent_seconds == null ? null : vietnamToday(Number(event.sent_seconds) * 1000);
    const windowStart = dueWindowStart({ occurrence, reminderDays: event.reminder_days, today, sentOn });
    if (!windowStart) continue;
    const result = await tryClaimAndNotify({ ...event, occurrence }, windowStart);
    if (result) summary.push(result);
  }
  return summary;
};

// clanId = null: quét toàn hệ thống (tác vụ nền, admin). Có clanId: chỉ nhắc lịch của dòng họ đó.
const processDueReminders = async (clanId = null) => {
  const today = vietnamToday();
  const events = await repository.listDueEvents({ clanId, today, earliest: addDays(today, -1) });

  const summary = [];
  for (const event of events) {
    const result = await tryClaimAndNotify(event);
    if (result) summary.push(result);
  }
  return [...summary, ...(await processRecurringReminders({ today, clanId, limit: MAX_REMINDERS_PER_RUN - summary.length }))];
};

// Nhắc ngay lúc tạo nếu lịch đã tới hạn nhắc, cùng điều kiện và cùng cách giành quyền gửi với tác vụ nền
// (quét đúng lúc đang tạo cũng không gửi trùng). Lịch đã nằm trong DB nên lỗi gửi không làm hỏng việc tạo:
// lần quét nền sau nhắc lại. Trả true nếu đã nhắc.
const remindOnCreate = async (created, { eventDate, reminderDays, repeatYearly }) => {
  const today = vietnamToday();
  if (repeatYearly && eventDate < addDays(today, -1)) {
    // Ngày gốc cũ hơn hôm qua: chỉ nhắc nếu lần lặp kế tiếp đã tới hạn.
    const sent = await processRecurringReminders({ today, eventId: created.id }).catch((error) => {
      console.error('calendar recurring reminder error:', { event_id: created.id, error: error.message });
      return [];
    });
    return sent.length > 0;
  }
  // Ghi lại chuyện đã qua (cũ hơn hôm qua) thì không báo cho dòng họ.
  if (eventDate < addDays(today, -1) || addDays(eventDate, -reminderDays) > today) return false;
  return Boolean(await tryClaimAndNotify(created));
};

const startCalendarReminderScheduler = () => {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const run = async () => {
    try {
      if (canSendRemindersNow()) await processDueReminders();
    } catch (error) {
      console.error('calendar reminder scheduler error:', error.message);
    }
  };

  setTimeout(run, 10000);
  setInterval(run, 5 * 60 * 1000);
};

module.exports = { processDueReminders, remindOnCreate, startCalendarReminderScheduler };
