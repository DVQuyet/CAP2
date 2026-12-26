const db = require('../../config/db');

// Chỉ dò cột, không sửa schema: cột và bảng của lịch do database/schema/ và database/migrations/ tạo (npm run migrate).
const RECHECK_MS = 60000;
let personLinkSupport = null;
let personLinkCheckedAt = 0;

// Cột person_id/repeat_yearly có thể chưa tồn tại (production chưa chạy migration): kiểm bằng SHOW COLUMNS,
// nhớ kết quả "có" mãi, kết quả "chưa có" chỉ nhớ 60 giây để migration xong là dùng được.
// Lỗi DB nhất thời thì báo lỗi, không coi là "chưa có": nếu không, lịch lưu lúc đó sẽ âm thầm mất người gắn và mất lặp.
const hasPersonLinkColumns = async () => {
  if (personLinkSupport === true) return true;
  if (personLinkSupport === false && Date.now() - personLinkCheckedAt < RECHECK_MS) return false;
  try {
    const [rows] = await db.query("SHOW COLUMNS FROM calendar_events WHERE Field IN ('person_id', 'repeat_yearly')");
    personLinkSupport = Array.isArray(rows) && rows.length >= 2;
  } catch (error) {
    if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
    personLinkSupport = false;
  }
  personLinkCheckedAt = Date.now();
  return personLinkSupport;
};

// calendar.controller gọi lúc nạp: nạp lại module (test) thì dò lại cột từ đầu.
const forgetPersonLinkSupport = () => {
  personLinkSupport = null;
};

module.exports = { hasPersonLinkColumns, forgetPersonLinkSupport };
