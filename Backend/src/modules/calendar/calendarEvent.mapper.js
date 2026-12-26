const { pad2, toIsoDate } = require('./lunarConversion');
const { can } = require('../../config/permissions');
const { isoParts, isoFromParts } = require('../../shared/utils/isoCalendar');

// Chuẩn hóa dữ liệu người dùng gửi lên và dựng JSON sự kiện lịch trả cho client. Hàm thuần, không đụng DB, không đụng req/res.
const EVENT_TYPES = new Set(['family', 'study', 'holiday', 'personal', 'lunar', 'birthday', 'death_anniversary', 'manager_event']);
const EVENT_VISIBILITIES = new Set(['personal', 'global']);

const toDisplayDate = (dateValue) => {
  const iso = toIsoDate(dateValue);
  if (!iso) return '';
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
};

// Ngày người dùng gửi -> YYYY-MM-DD; không đọc được hoặc không có thật (31/02) thì null.
const readDate = (value) => {
  const iso = toIsoDate(value);
  if (!iso) return null;
  const original = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.exec(String(value).trim())?.[0] || iso;
  const { year, month, day } = isoParts(original.replaceAll('/', '-'));
  return isoFromParts(year, month, day) === `${year}-${pad2(month)}-${pad2(day)}` ? iso : null;
};

const normalizeText = (value, max = 255) => String(value || '').trim().slice(0, max);

const normalizeEventType = (value) => {
  const type = String(value || 'personal').trim().toLowerCase();
  return EVENT_TYPES.has(type) ? type : 'personal';
};

const normalizeVisibility = (value) => {
  const visibility = String(value || 'personal').trim().toLowerCase();
  return EVENT_VISIBILITIES.has(visibility) ? visibility : 'personal';
};

const normalizeReminderDays = (value) => {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return 0;
  return Math.min(365, Math.max(0, Math.round(number)));
};

const canManageClanCalendar = (user) => can(user, 'clan.manage');

// Quản lý chỉ quản lịch chung của dòng họ. Lịch cá nhân là của riêng người tạo: danh sách không hiện cho ai khác,
// nên cũng không cho sửa, xóa (và đọc nội dung qua phản hồi) bằng cách đoán ID.
const canManageCalendarEvent = (user, row) => {
  if (!row || !user?.id) return false;
  if (Number(row.creator_account_id) === Number(user.id)) return true;
  return row.visibility === 'global' && canManageClanCalendar(user);
};

// user: người đang xem, để tính can_edit/can_delete; bỏ trống (gửi nhắc) thì cả hai là false.
const mapEventRow = (row, user = null) => {
  const visibility = row.visibility || 'personal';
  const manageable = canManageCalendarEvent(user, row);

  return {
    id: row.id,
    clan_id: row.clan_id,
    creator_account_id: row.creator_account_id,
    // Email chỉ cho người quản được lịch này thấy; thành viên khác thấy tên chung.
    creator_name: row.creator_name || (manageable && row.creator_email) || 'Thành viên',
    title: row.title,
    date: toIsoDate(row.event_date),
    event_date: toIsoDate(row.event_date),
    time: row.event_time || '',
    event_time: row.event_time || '',
    type: row.type || 'personal',
    note: row.note || '',
    person_id: row.person_id ?? null,
    repeat_yearly: Boolean(Number(row.repeat_yearly || 0)),
    visibility,
    scope: visibility,
    is_global: visibility === 'global',
    // Sự kiện chung do thành viên gửi: 'pending' (chờ trưởng họ duyệt) hoặc 'rejected'; lịch cũ không có cột là đã duyệt.
    approval_status: row.approval_status || 'approved',
    rejection_reason: row.approval_status === 'rejected' ? row.rejection_reason || '' : '',
    can_edit: manageable,
    can_delete: manageable,
    reminder_days: Number(row.reminder_days || 0),
    reminder_sent_at: row.reminder_sent_at || null,
    email_sent_at: row.email_sent_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

module.exports = {
  toDisplayDate, readDate, normalizeText, normalizeEventType, normalizeVisibility, normalizeReminderDays,
  canManageClanCalendar, canManageCalendarEvent, mapEventRow,
};
