const { isSmtpConfigured } = require('../../shared/utils/email');
const { isAdmin } = require('../../config/permissions');
const { getManagerClanId } = require('../manager/managerClan.service');
const calendarService = require('./calendar.service');
const reminderService = require('./calendarReminder.service');
const calendarSchema = require('./calendarSchema');
const { mapEventRow } = require('./calendarEvent.mapper');
const { buildYearlyPersonEvents } = require('./personAnniversary.service');
const { convertLunar2SolarDate, solarIsoToLunar } = require('./lunarConversion');
const { announcePendingEvent, announcePendingWithdrawn } = require('./calendarApproval.service');
const { isPendingApproval } = require('./calendarApproval');
const { realtime } = require('../manager/realtimeChannel');

calendarSchema.forgetPersonLinkSupport();

const requestedClanId = (req) => req.query?.clan_id || req.body?.clan_id;

// Lỗi nghiệp vụ trả đúng mã và câu báo của nó; lỗi khác ghi log, client chỉ nhận câu chung.
const sendError = (res, error, { log, message }) => {
  if (error instanceof calendarService.CalendarError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  console.error(log, error);
  return res.status(500).json({ success: false, message });
};

// Lịch chung báo cho cả dòng họ, lịch cá nhân chỉ báo cho người tạo.
const emitCalendarUpdated = (req, event, action = 'calendar_updated') => {
  const io = req.app?.locals?.io;

  if (!io || !event) {
    console.warn('⚠️ Không thể emit calendar_updated: thiếu io hoặc event');
    return;
  }

  const payload = {
    action,
    event_id: event.id || event.event_id || null,
    clan_id: event.clan_id || null,
    visibility: event.visibility || 'personal',
    actor_account_id: req.user?.id || req.user?.account_id || null,
    updated_at: new Date().toISOString(),
  };

  if (payload.visibility === 'global' && payload.clan_id) {
    io.to(`clan_${payload.clan_id}`).emit('calendar_updated', payload);
    return;
  }

  const accountId = event.creator_account_id || req.user?.id || req.user?.account_id;

  if (accountId) {
    io.to(`account_${accountId}`).emit('calendar_updated', payload);
  }
};

const savedMessage = (event, fallback) => (isPendingApproval(event) ? 'Đã gửi sự kiện chung, chờ trưởng họ duyệt mới hiện cho cả họ.' : fallback);

exports.listEvents = async (req, res) => {
  try {
    const result = await calendarService.listEvents({
      user: req.user,
      requestedClanId: requestedClanId(req),
      from: req.query.from || req.query.date_from,
      to: req.query.to || req.query.date_to,
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return sendError(res, error, { log: 'calendar listEvents error:', message: 'Lỗi lấy lịch.' });
  }
};

exports.createEvent = async (req, res) => {
  try {
    const created = await calendarService.createEvent({ user: req.user, requestedClanId: requestedClanId(req), body: req.body });
    emitCalendarUpdated(req, created, 'calendar_event_created');
    await announcePendingEvent(realtime(req), created);
    return res.status(201).json({ success: true, message: savedMessage(created, 'Đã tạo lịch quan trọng.'), event: mapEventRow(created, req.user) });
  } catch (error) {
    return sendError(res, error, { log: 'calendar createEvent error:', message: 'Lỗi tạo lịch.' });
  }
};

exports.updateEvent = async (req, res) => {
  try {
    const updated = await calendarService.updateEvent({
      user: req.user, requestedClanId: requestedClanId(req), eventId: req.params.id, body: req.body,
    });
    emitCalendarUpdated(req, updated, 'calendar_event_updated');
    await announcePendingEvent(realtime(req), updated);
    return res.json({ success: true, message: savedMessage(updated, 'Đã cập nhật lịch.'), event: mapEventRow(updated, req.user) });
  } catch (error) {
    return sendError(res, error, { log: 'calendar updateEvent error:', message: 'Lỗi cập nhật lịch.' });
  }
};

exports.deleteEvent = async (req, res) => {
  try {
    const deleted = await calendarService.deleteEvent({ user: req.user, requestedClanId: requestedClanId(req), eventId: req.params.id });
    emitCalendarUpdated(req, deleted, 'calendar_event_deleted');
    await announcePendingWithdrawn(realtime(req), deleted);
    return res.json({ success: true, message: 'Đã xóa lịch.' });
  } catch (error) {
    return sendError(res, error, { log: 'calendar deleteEvent error:', message: 'Lỗi xóa lịch.' });
  }
};

exports.runDueReminders = async (req, res) => {
  try {
    // Manager chỉ xử lý dòng họ của mình; chỉ admin mới chạy toàn hệ thống.
    const clanId = isAdmin(req.user) ? null : await getManagerClanId(req.user.id);
    if (!isAdmin(req.user) && clanId == null) return res.status(404).json({ success: false, message: 'Không xác định được dòng họ của manager.' });
    const summary = await reminderService.processDueReminders(clanId);
    return res.json({ success: true, processed: summary.length, summary, smtp_configured: isSmtpConfigured() });
  } catch (error) {
    return sendError(res, error, { log: 'calendar runDueReminders error:', message: 'Lỗi chạy nhắc lịch.' });
  }
};

// Module khác (trợ lý, AI soạn bài, server.js) đang lấy các hàm này từ controller: giữ nguyên tên export.
exports.resolveClanId = (req) => calendarService.resolveClanIdFor(req.user, requestedClanId(req));
exports.startCalendarReminderScheduler = reminderService.startCalendarReminderScheduler;
exports.processDueReminders = reminderService.processDueReminders;
exports.buildYearlyPersonEvents = buildYearlyPersonEvents;
exports.convertLunar2SolarDate = convertLunar2SolarDate;
exports.solarIsoToLunar = solarIsoToLunar;
exports.hasPersonLinkColumns = calendarSchema.hasPersonLinkColumns;
