const db = require('../../config/db');
const { weakPasswordBody } = require('../../shared/validation/passwordPolicy');

async function transaction(work) {
  const connection = await db.getConnection();
  try {
    // Như withRelationTransaction: chờ khóa dòng họ xong phải thấy số người/tài khoản vừa ghi.
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try { await connection.rollback(); } catch (_) { /* Giữ lỗi ban đầu. */ }
    throw error;
  } finally {
    connection.release();
  }
}

class AdminInputError extends Error {
  constructor(status, payload) {
    super(payload.message);
    this.status = status;
    this.payload = payload;
  }
}

function reject(status, message) {
  throw new AdminInputError(status, { success: false, message });
}

function checkPassword(password, identity) {
  const weak = weakPasswordBody(password, identity);
  if (weak) throw new AdminInputError(400, weak);
}

// Đổi kết quả kiểm giới hạn/chuyển họ không đạt thành lỗi trả cho client.
function assertAllowed({ ok, status, code, message, billing }) {
  if (!ok) throw new AdminInputError(status, { success: false, code, message, billing });
}

module.exports = { assertAllowed, transaction, AdminInputError, reject, checkPassword };
