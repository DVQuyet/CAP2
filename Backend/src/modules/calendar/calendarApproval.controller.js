const { realtime } = require('../manager/realtimeChannel');
const { CalendarError } = require('./calendar.service');
const approvalService = require('./calendarApproval.service');
const { mapEventRow } = require('./calendarEvent.mapper');

const requestedClanId = (req) => req.query?.clan_id || req.body?.clan_id;

const sendError = (res, error, { log, message }) => {
  if (error instanceof CalendarError) return res.status(error.status).json({ success: false, message: error.message });
  console.error(log, error);
  return res.status(500).json({ success: false, message });
};

// Duyệt xong sự kiện thành lịch chung: cả họ tải lại lịch. Từ chối: chỉ người tạo tải lại.
const emitReviewed = (req, event, approved) => {
  const io = req.app?.locals?.io;
  if (!io || !event) return;
  const payload = {
    action: approved ? 'calendar_event_approved' : 'calendar_event_rejected',
    event_id: event.id, clan_id: event.clan_id, visibility: event.visibility, updated_at: new Date().toISOString(),
  };
  io.to(approved ? `clan_${event.clan_id}` : `account_${event.creator_account_id}`).emit('calendar_updated', payload);
};

exports.listPendingEvents = async (req, res) => {
  try {
    const result = await approvalService.listPendingEvents({ user: req.user, requestedClanId: requestedClanId(req) });
    return res.json({ success: true, ...result });
  } catch (error) {
    return sendError(res, error, { log: 'calendar listPendingEvents error:', message: 'Lỗi lấy sự kiện chờ duyệt.' });
  }
};

const review = (approve) => async (req, res) => {
  try {
    const event = await approvalService.reviewEvent({
      user: req.user, requestedClanId: requestedClanId(req), eventId: req.params.id, approve, reason: req.body?.reason, realtime: realtime(req),
    });
    emitReviewed(req, event, approve);
    return res.json({
      success: true,
      message: approve ? 'Đã duyệt, sự kiện hiện cho cả dòng họ.' : 'Đã từ chối sự kiện.',
      event: mapEventRow(event, req.user),
    });
  } catch (error) {
    return sendError(res, error, { log: 'calendar reviewEvent error:', message: 'Lỗi duyệt sự kiện.' });
  }
};

exports.approveEvent = review(true);
exports.rejectEvent = review(false);
