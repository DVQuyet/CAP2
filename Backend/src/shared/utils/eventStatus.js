const { vietnamToday } = require('./vietnamDate');

// Các truy vấn sự kiện đều dùng bí danh e. Lấy ngày một lần cho cả ba phép so sánh.
const eventStatusSql = `CASE
    WHEN COALESCE(e.end_date, e.start_date, e.event_date) < ? THEN 'ended'
    WHEN COALESCE(e.start_date, e.event_date) <= ?
      AND COALESCE(e.end_date, e.start_date, e.event_date) >= ? THEN 'ongoing'
    ELSE 'upcoming'
END`;
const eventStatusParams = (today = vietnamToday()) => [today, today, today];

module.exports = { eventStatusSql, eventStatusParams };
