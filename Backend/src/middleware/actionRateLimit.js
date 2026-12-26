// Giới hạn lượt theo tài khoản cho các thao tác bản soát 26/12 (mục N) nêu là chưa có giới hạn riêng:
// tạo nhắc việc, tạo lịch, báo đóng quỹ, xuất PDF sổ gia phả. Cùng lõi đếm với authRateLimit.js; đặt sau verifyToken.
const { createRateLimit } = require('./rateLimitCore');
const { byAccount } = require('./authRateLimit');

const MINUTE = 60 * 1000;
const envNumber = (name, fallback) => {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
};
const perAccount = (name, max, envName) => createRateLimit({
    name, windowMs: 10 * MINUTE, max: envNumber(envName, max), keyGenerator: byAccount,
});

module.exports = {
    // Mỗi nhắc việc là một dòng và một thông báo về sau.
    reminderCreateRateLimit: perAccount('reminder-create', 30, 'REMINDER_CREATE_RATE_LIMIT_MAX'),
    // Lịch của thành viên vào hàng chờ duyệt và báo cho quản lý.
    calendarCreateRateLimit: perAccount('calendar-create', 30, 'CALENDAR_CREATE_RATE_LIMIT_MAX'),
    // Báo đóng quỹ tạo khoản chờ xác nhận và báo cho quản lý.
    fundReportRateLimit: perAccount('fund-report', 20, 'FUND_REPORT_RATE_LIMIT_MAX'),
    // Dựng PDF đọc cả cây và tốn CPU của tiến trình duy nhất.
    bookPdfRateLimit: perAccount('book-pdf', 10, 'BOOK_PDF_RATE_LIMIT_MAX'),
};
