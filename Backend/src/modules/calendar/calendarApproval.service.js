const { isAdmin } = require('../../config/permissions');
const { emitPendingChange, notifyApprovalResult } = require('../manager/approvalNotice.service');
const { getClanManagerAccounts } = require('../manager/managerClan.service');
const { tryDelivery } = require('../manager/notification.service');
const { createNotification } = require('../../shared/utils/notifications');
const { CalendarError, resolveClanIdFor } = require('./calendar.service');
const { isPendingApproval } = require('./calendarApproval');
const { mapEventRow, normalizeText, toDisplayDate } = require('./calendarEvent.mapper');
const { toIsoDate } = require('./lunarConversion');
const { remindOnCreate } = require('./calendarReminder.service');
const calendarRepository = require('./calendar.repository');
const repository = require('./calendarApproval.repository');

const REVIEW_LINK = '/manager/calendar';
const NOT_PENDING = 'Không tìm thấy sự kiện đang chờ duyệt.';
const RESULT_TITLES = { approved: 'Sự kiện chung đã được duyệt', rejected: 'Sự kiện chung bị từ chối' };

// Thành viên vừa gửi (hoặc sửa) sự kiện chung: báo cho quản lý của dòng họ, thành viên khác không biết.
// Lỗi gửi thông báo không làm hỏng việc lưu lịch.
const announcePendingEvent = async (realtime, event) => {
  if (!isPendingApproval(event)) return;
  const notice = {
    type: 'calendar_event_pending',
    title: 'Sự kiện chung chờ duyệt',
    message: `"${event.title}" ngày ${toDisplayDate(event.event_date)} đang chờ bạn duyệt để hiện cho cả họ.`,
    link_url: REVIEW_LINK,
  };
  const managers = await tryDelivery('danh sách quản lý', () => getClanManagerAccounts(event.clan_id));
  for (const accountId of managers || []) {
    await tryDelivery('thông báo sự kiện chờ duyệt', () => createNotification({ accountId, ...notice }));
  }
  await emitPendingChange(realtime, event.clan_id, 'calendar_event', 'pending', event.id);
};

// Người tạo xóa sự kiện đang chờ duyệt: khung chờ duyệt của quản lý tải lại.
const announcePendingWithdrawn = async (realtime, event) => {
  if (isPendingApproval(event)) await emitPendingChange(realtime, event.clan_id, 'calendar_event', 'deleted', event.id);
};

const listPendingEvents = async ({ user, requestedClanId }) => {
  const clanId = await resolveClanIdFor(user, requestedClanId);
  if (!clanId) throw new CalendarError(404, 'Không xác định được dòng họ để xem lịch.');
  const rows = await repository.listPending(clanId);
  return { events: rows.map((row) => ({ ...mapEventRow(row, user), can_review: true })), clan_id: clanId };
};

// Quản lý chỉ duyệt sự kiện của dòng họ mình. Quản trị tìm theo ID; đã nêu clan_id thì sự kiện phải thuộc đúng họ đó.
const findPendingEvent = async (user, requestedClanId, eventId) => {
  if (!Number.isInteger(eventId) || eventId <= 0) throw new CalendarError(400, 'ID lịch không hợp lệ.');
  const existing = isAdmin(user) && !(Number(requestedClanId) > 0)
    ? await calendarRepository.findEvent(eventId)
    : await calendarRepository.findEventInClan(eventId, await resolveClanIdFor(user, requestedClanId));
  if (!existing || !isPendingApproval(existing)) throw new CalendarError(404, NOT_PENDING);
  return existing;
};

// Trả dòng calendar_events sau khi duyệt/từ chối. Duyệt xong sự kiện mới thành lịch chung và mới nhắc cả họ.
const reviewEvent = async ({ user, requestedClanId, eventId: idInput, approve, reason: reasonInput, realtime }) => {
  const eventId = Number(idInput);
  const existing = await findPendingEvent(user, requestedClanId, eventId);
  const reason = normalizeText(reasonInput, 500) || 'Không có lý do';
  const changed = approve
    ? await repository.approvePending(eventId, existing.clan_id)
    : await repository.rejectPending(eventId, existing.clan_id, reason);
  if (!changed) throw new CalendarError(409, 'Sự kiện này đã được người khác xử lý.');

  const updated = await calendarRepository.findEvent(eventId);
  if (approve) {
    await remindOnCreate(updated, {
      eventDate: toIsoDate(updated.event_date), reminderDays: Number(updated.reminder_days || 0), repeatYearly: Number(updated.repeat_yearly || 0),
    });
  }
  const status = approve ? 'approved' : 'rejected';
  await emitPendingChange(realtime, existing.clan_id, 'calendar_event', status, eventId);
  await notifyApprovalResult(realtime, existing.creator_account_id, {
    relatedType: 'calendar',
    relatedId: eventId,
    title: RESULT_TITLES[status],
    message: approve
      ? `Sự kiện "${existing.title}" đã được duyệt và hiện cho cả dòng họ.`
      : `Sự kiện "${existing.title}" bị từ chối. Lý do: ${reason}`,
  });
  return updated;
};

module.exports = { announcePendingEvent, announcePendingWithdrawn, listPendingEvents, reviewEvent };
