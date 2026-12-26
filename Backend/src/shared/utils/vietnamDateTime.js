// Giờ hẹn (cột DATETIME như family_memories.scheduled_publish_at) lưu theo giờ Việt Nam: ô datetime-local của giao diện gửi
// giờ trên đồng hồ người dùng, không kèm múi giờ. Vì vậy không so với NOW() (TiDB chạy UTC, lệch 7 giờ) và không để mysql2
// tự đổi sang Date theo múi giờ máy chủ: dùng ba hàm dưới đây ở cả lúc ghi, lúc so và lúc trả về.
const { isoFromParts } = require('./isoCalendar');

const OFFSET = '+07:00';
const OFFSET_MS = 7 * 3600 * 1000;
const PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i;

// "Bây giờ" theo giờ Việt Nam, không phụ thuộc múi giờ của phiên DB. Việt Nam không đổi giờ mùa hè.
const VIETNAM_NOW_SQL = 'DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 HOUR)';

// Cột giờ Việt Nam -> chuỗi ISO có +07:00 để client đọc đúng thời điểm.
const vietnamIsoSql = (column) => `DATE_FORMAT(${column}, '%Y-%m-%dT%H:%i:%s${OFFSET}')`;

// Giờ client gửi -> 'YYYY-MM-DD HH:mm:ss' giờ Việt Nam. Không ghi múi giờ thì hiểu là giờ Việt Nam.
// Bỏ trống trả null, sai định dạng trả undefined.
function parseVietnamDateTime(value) {
    const text = String(value ?? '').trim();
    if (!text) return null;
    const match = PATTERN.exec(text);
    if (!match) return undefined;
    const [, year, month, day, time, second = '00', zone = OFFSET] = match;
    const date = `${year}-${month}-${day}`;
    if (Number.isNaN(Date.parse(date)) || isoFromParts(Number(year), Number(month), Number(day)) !== date) return undefined;
    const offset = zone.toUpperCase() === 'Z' ? 'Z' : `${zone.slice(0, 3)}:${zone.slice(-2)}`;
    const instant = Date.parse(`${date}T${time}:${second}${offset}`);
    if (Number.isNaN(instant)) return undefined;
    return new Date(instant + OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');
}

module.exports = { VIETNAM_NOW_SQL, vietnamIsoSql, parseVietnamDateTime };
