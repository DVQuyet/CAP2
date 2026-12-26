// Lịch đã lưu (calendar_events) mà trợ lý được đọc ra cho người hỏi: lịch chung hoặc lịch của chính họ, rồi lọc bằng ĐÚNG hàm
// của trang lịch (calendar/visibleEvents.js) để không kể lịch gắn với người bị ẩn trên cây. Không viết quy tắc thứ hai ở đây.
const { visibleEvents } = require('../calendar/visibleEvents');
const { queryOptional } = require('./chatbotUtils');

const asViewer = (user, accountId) => ({ ...(user || {}), id: accountId });

const visibleRows = (clanId, user, accountId, rows) => visibleEvents(clanId, asViewer(user, accountId), rows);

// SELECT *: cột person_id có thể chưa có trên DB cũ. Chỉ trả các cột cần đọc ra, không trả người gắn và người tạo.
// Lấy dư rồi mới cắt để lịch bị ẩn không chiếm chỗ của lịch khác.
async function readRows({ clanId, user, accountId, limit }, sql, params) {
    const rows = await visibleRows(clanId, user, accountId, await queryOptional(sql, params));
    return rows.slice(0, limit).map(({ title, event_date, event_time }) => ({ title, event_date, event_time }));
}

async function savedEventsByTitle({ clanId, user, accountId, keyword }) {
    if (!accountId) return [];
    return readRows({ clanId, user, accountId, limit: 20 },
        `SELECT * FROM calendar_events WHERE clan_id = ? AND title LIKE ? AND (visibility = 'global' OR creator_account_id = ?) ORDER BY event_date ASC LIMIT 100`,
        [clanId, `%${keyword}%`, accountId]);
}

async function savedEventsBetween({ clanId, user, accountId, from, to }) {
    if (!accountId) return [];
    return readRows({ clanId, user, accountId, limit: 8 },
        `SELECT *
         FROM calendar_events
         WHERE clan_id = ?
           AND event_date BETWEEN ? AND ?
           AND (visibility = 'global' OR creator_account_id = ?)
         ORDER BY event_date ASC, event_time ASC
         LIMIT 50`,
        [clanId, from, to, accountId]);
}

module.exports = { savedEventsByTitle, savedEventsBetween, visibleRows };
