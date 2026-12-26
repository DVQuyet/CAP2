const { vietnamToday } = require('../../shared/utils/vietnamDate');
const { daysBetween } = require('../../shared/utils/isoCalendar');
const { isAdmin } = require('../../config/permissions');
const { applyYearlyRecurrence, autoEventRange } = require('./calendarRecurrence');
const { toIsoDate } = require('./lunarConversion');
const { hasPersonLinkColumns } = require('./calendarSchema');
const { buildManagerEventsForCalendar } = require('./managerCalendarEvents.service');
const { buildYearlyPersonEvents } = require('./personAnniversary.service');
const { remindOnCreate } = require('./calendarReminder.service');
const {
  readDate, normalizeText, normalizeEventType, normalizeVisibility, normalizeReminderDays, canManageCalendarEvent, mapEventRow,
} = require('./calendarEvent.mapper');
const repository = require('./calendar.repository');
const { setApproval } = require('./calendarApproval.repository');
const { PENDING, approvalStatusOf, requestedScopeOf, resolveScope } = require('./calendarApproval');
const { visibleEvents } = require('./visibleEvents');

// Lỗi nghiệp vụ kèm mã HTTP và câu báo cho người dùng; controller chuyển thành phản hồi.
class CalendarError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const MAX_RANGE_DAYS = 3660;
const INVALID_DATE = 'Ngày lịch không hợp lệ.';
const PERSON_NOT_IN_CLAN = 'Người được gắn với lịch không thuộc dòng họ này.';

// requestedClanId chỉ có tác dụng với admin; vai trò khác luôn dùng dòng họ của mình.
const resolveClanIdFor = async (user, requestedClanId) => {
  const context = await repository.findUserContext(user.id);
  if (isAdmin(user)) {
    const requested = Number(requestedClanId);
    if (Number.isFinite(requested) && requested > 0) return requested;
    return context?.clan_id || repository.findFirstClanId();
  }
  return context?.clan_id || repository.findMembershipClanId(user.id);
};

// Sinh nhật và ngày giỗ tính lại cho từng người từng năm: khoảng quá dài làm nghẽn tiến trình duy nhất của máy chủ.
// Bỏ trống thì xem cả năm nay.
const readRange = (fromInput, toInput, today) => {
  const from = fromInput ? readDate(fromInput) : `${today.slice(0, 4)}-01-01`;
  const to = toInput ? readDate(toInput) : `${today.slice(0, 4)}-12-31`;
  if (!from || !to || from > to) throw new CalendarError(400, 'Khoảng ngày xem lịch không hợp lệ.');
  if (daysBetween(from, to) > MAX_RANGE_DAYS) throw new CalendarError(400, 'Chỉ xem được tối đa 10 năm mỗi lần.');
  return { from, to };
};

const listEvents = async ({ user, requestedClanId, from: fromInput, to: toInput }) => {
  const clanId = await resolveClanIdFor(user, requestedClanId);
  if (!clanId) throw new CalendarError(404, 'Không xác định được dòng họ để xem lịch.');

  const today = vietnamToday();
  const { from, to } = readRange(fromInput, toInput, today);

  const withRecurrence = await hasPersonLinkColumns();
  const rows = await repository.listVisibleEvents({ clanId, from, to, accountId: user.id, withRecurrence });
  const dbEvents = rows.map((row) => mapEventRow(row, user));
  const autoPersonEvents = await buildYearlyPersonEvents({ clanId, ...autoEventRange({ userEvents: dbEvents, from, to }) });
  // Lặp hằng năm cho sự kiện gắn người, đồng thời không trùng ngày giỗ/sinh nhật tự tính (theo người + loại + lần).
  const { userEvents, autoEvents: personEvents } = applyYearlyRecurrence({ userEvents: dbEvents, autoEvents: autoPersonEvents, from, to });
  const managerEvents = await buildManagerEventsForCalendar({ clanId, from, to, today });
  const events = (await visibleEvents(clanId, user, [...userEvents, ...personEvents, ...managerEvents])).sort((a, b) => {
    const dateCompare = String(a.event_date || a.date).localeCompare(String(b.event_date || b.date));
    if (dateCompare !== 0) return dateCompare;
    return String(a.title || '').localeCompare(String(b.title || ''), 'vi');
  });

  return { events, clan_id: clanId, clan_name: await repository.findClanName(clanId) };
};

// Gắn người + lặp hằng năm: chỉ ghi khi DB đã có cột; người phải thuộc đúng dòng họ.
// Trường không gửi lên thì giữ giá trị của `existing` (khi sửa) hoặc để trống (khi tạo).
const readPersonLink = async (body, clanId, supported, existing = {}) => {
  let personId = existing.person_id ?? null;
  let repeatYearly = Number(existing.repeat_yearly || 0) ? 1 : 0;
  if (!supported) return { person_id: personId, repeat_yearly: repeatYearly };

  const personInput = body.person_id !== undefined ? body.person_id : body.personId;
  if (personInput !== undefined) {
    const requested = Number(personInput);
    personId = Number.isInteger(requested) && requested > 0 ? requested : null;
    if (personId && personId !== Number(existing.person_id) && !(await repository.personInClan(personId, clanId))) {
      throw new CalendarError(400, PERSON_NOT_IN_CLAN);
    }
  }
  const repeatInput = body.repeat_yearly ?? body.repeatYearly;
  if (repeatInput !== undefined) repeatYearly = [true, 1, '1', 'true'].includes(repeatInput) ? 1 : 0;
  return { person_id: personId, repeat_yearly: repeatYearly };
};

// Trả dòng calendar_events vừa tạo.
const createEvent = async ({ user, requestedClanId, body }) => {
  const clanId = await resolveClanIdFor(user, requestedClanId);
  if (!clanId) throw new CalendarError(404, 'Không xác định được dòng họ để tạo lịch.');

  const event = {
    clan_id: clanId,
    creator_account_id: user.id,
    title: normalizeText(body.title),
    event_date: readDate(body.date || body.event_date),
    event_time: normalizeText(body.time || body.event_time, 10) || null,
    type: normalizeEventType(body.type),
    note: normalizeText(body.note, 2000) || null,
    ...resolveScope(user, normalizeVisibility(body.visibility || body.scope)),
    reminder_days: normalizeReminderDays(body.reminder_days ?? body.reminderDays),
  };
  if (!event.title) throw new CalendarError(400, 'Tên lịch không được để trống.');
  if (!event.event_date) throw new CalendarError(400, INVALID_DATE);

  const withPersonLink = await hasPersonLinkColumns();
  Object.assign(event, await readPersonLink(body, clanId, withPersonLink));

  const eventId = await repository.insertEvent(event, withPersonLink);
  // Thành viên tạo sự kiện chung: dòng vừa ghi là lịch riêng, đánh dấu chờ trưởng họ duyệt.
  if (event.approval_status === PENDING) await setApproval(eventId, PENDING);
  const created = await repository.findEvent(eventId);
  const reminded = await remindOnCreate(created, { eventDate: event.event_date, reminderDays: event.reminder_days, repeatYearly: event.repeat_yearly });
  if (reminded) created.reminder_sent_at = new Date();
  return created;
};

// Tìm lịch trong dòng họ của người gọi và kiểm quyền sửa/xóa.
const findManageableEvent = async ({ user, requestedClanId, eventId, forbiddenMessage }) => {
  const clanId = await resolveClanIdFor(user, requestedClanId);
  const existing = await repository.findEventInClan(eventId, clanId);
  if (!existing) throw new CalendarError(404, 'Không tìm thấy lịch.');
  if (!canManageCalendarEvent(user, existing)) throw new CalendarError(403, forbiddenMessage);
  return { clanId, existing };
};

const readEventId = (value) => {
  const eventId = Number(value);
  if (!Number.isFinite(eventId)) throw new CalendarError(400, 'ID lịch không hợp lệ.');
  return eventId;
};

// Trả dòng calendar_events sau khi sửa. Trường không gửi lên thì giữ giá trị cũ.
const updateEvent = async ({ user, requestedClanId, eventId: idInput, body }) => {
  const eventId = readEventId(idInput);
  const { clanId, existing } = await findManageableEvent({ user, requestedClanId, eventId, forbiddenMessage: 'Bạn chỉ được sửa lịch do mình tạo.' });

  const event = {
    title: normalizeText(body.title || existing.title),
    event_date: readDate(body.date || body.event_date || existing.event_date),
    event_time: normalizeText(body.time ?? body.event_time ?? existing.event_time, 10) || null,
    type: normalizeEventType(body.type || existing.type),
    note: normalizeText(body.note ?? existing.note, 2000) || null,
    // Thành viên sửa sự kiện chung của mình (kể cả bản đã duyệt): về lại chờ duyệt, bản cũ ẩn với người khác cho tới khi duyệt.
    ...resolveScope(user, normalizeVisibility(body.visibility || body.scope || requestedScopeOf(existing))),
    reminder_days: normalizeReminderDays(body.reminder_days ?? body.reminderDays ?? existing.reminder_days),
  };
  if (!event.event_date) throw new CalendarError(400, INVALID_DATE);
  const resetReminder = event.event_date !== toIsoDate(existing.event_date) || event.reminder_days !== Number(existing.reminder_days || 0);

  const withPersonLink = await hasPersonLinkColumns();
  Object.assign(event, await readPersonLink(body, clanId, withPersonLink, existing));
  await repository.updateEvent(eventId, event, { resetReminder, withPersonLink });
  if (event.approval_status !== approvalStatusOf(existing)) await setApproval(eventId, event.approval_status);
  return repository.findEvent(eventId);
};

// Trả dòng calendar_events vừa xóa.
const deleteEvent = async ({ user, requestedClanId, eventId: idInput }) => {
  const eventId = readEventId(idInput);
  const { existing } = await findManageableEvent({ user, requestedClanId, eventId, forbiddenMessage: 'Bạn chỉ được xóa lịch do mình tạo.' });
  await repository.deleteEvent(eventId);
  return existing;
};

module.exports = { CalendarError, resolveClanIdFor, listEvents, createEvent, updateEvent, deleteEvent };
