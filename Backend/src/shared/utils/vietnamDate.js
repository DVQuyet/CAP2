// "Hôm nay" (YYYY-MM-DD) theo giờ Việt Nam, kể cả khi máy chủ chạy giờ UTC. Không dùng toISOString(): trước 7 giờ sáng
// ở Việt Nam nó vẫn trả ngày hôm trước.
const DAY = { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' };

const vietnamToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', DAY).format(now);

module.exports = { vietnamToday };
