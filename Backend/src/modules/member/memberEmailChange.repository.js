const db = require("../../config/db");

async function findPasswordHash(accountId) {
  const [rows] = await db.query("SELECT password FROM accounts WHERE id = ? LIMIT 1", [accountId]);
  return rows.length ? String(rows[0].password ?? "") : null;
}

async function isEmailTaken(email, accountId) {
  const [rows] = await db.query("SELECT id FROM accounts WHERE LOWER(TRIM(email)) = ? AND id <> ?", [email, accountId]);
  return rows.length > 0;
}

// Ghi email mới cùng mốc password_changed_at: verifyToken từ chối mọi token cấp trước mốc này (như khi đổi mật khẩu).
// Thiếu cột (chưa chạy migrate) thì chỉ đổi email, token cũ vẫn dùng được như trước.
async function setLoginEmail(executor, accountId, email) {
  const changedAt = Math.floor(Date.now() / 1000);
  try {
    await executor.query(
      "UPDATE accounts SET email = ?, password_changed_at = FROM_UNIXTIME(?) WHERE id = ?",
      [email, changedAt, accountId]
    );
  } catch (error) {
    if (error.code !== "ER_BAD_FIELD_ERROR") throw error;
    await executor.query("UPDATE accounts SET email = ? WHERE id = ?", [email, accountId]);
  }
  return changedAt;
}

module.exports = { findPasswordHash, isEmailTaken, setLoginEmail };
