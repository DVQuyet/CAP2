// Tác vụ nền chỉ gửi nhắc lịch từ giờ này (giờ Việt Nam) trở đi, để thông báo và email không tới lúc nửa đêm.
// Trước 26/12/2026 "hôm nay" tính theo UTC nên lượt nhắc đầu ngày rơi vào khoảng 7h sáng Việt Nam; giữ thói quen đó.
// Nút "chạy nhắc lịch" của quản lý/admin không qua đây: bấm lúc nào gửi lúc đó.
const { timeZone } = require('../../shared/utils/vietnamDate');

const DEFAULT_START_HOUR = 7;
const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });

function reminderStartHour(env = process.env) {
    const raw = String(env.REMINDER_START_HOUR ?? '').trim();
    const hour = Number(raw);
    return raw !== '' && Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : DEFAULT_START_HOUR;
}

const vietnamHour = (now = new Date()) => Number(hourFormat.format(now));

const canSendRemindersNow = (now = new Date(), env = process.env) => vietnamHour(now) >= reminderStartHour(env);

module.exports = { canSendRemindersNow, reminderStartHour, vietnamHour, DEFAULT_START_HOUR };
