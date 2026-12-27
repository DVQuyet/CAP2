// Điều kiện để nhận một lời mời: đúng dòng họ và gói dịch vụ còn chỗ. Gọi trong transaction nhận lời mời.
const db = require("../../config/db");
const { ensureCanAddAccount, ensureCanAddPerson } = require("../manager/common.service");
const { lockClanCapacity } = require("../manager/clanCapacity.service");

// Mở transaction READ COMMITTED: chờ khóa dòng họ xong phải đếm thấy người vừa được thêm.
async function beginCapacityTransaction(connection) {
  await connection.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
  await connection.beginTransaction();
}

// Nhận khóa lời mời trước dòng họ, mời lại khóa theo chiều ngược lại. Khi bị chọn
// làm nạn nhân deadlock, đọc lại toàn bộ điều kiện một lần sau khi hoàn tác.
// Không thử lại khi đã gọi COMMIT hoặc khi không xác nhận được việc hoàn tác.
async function runInvitationTransaction(work) {
  for (let attempt = 0; ; attempt++) {
    const connection = await db.getConnection();
    let writing = false;
    try {
      await beginCapacityTransaction(connection);
      writing = true;
      const result = await work(connection);
      writing = false;
      if (result.refused) await connection.rollback();
      else await connection.commit();
      return result;
    } catch (error) {
      try { await connection.rollback(); } catch { throw error; }
      if (!writing || attempt !== 0 || error.code !== "ER_LOCK_DEADLOCK") throw error;
    } finally {
      connection.release();
    }
  }
}

// Trả null nếu còn chỗ, hoặc { status, body }.
async function checkCapacity(connection, clanId, checks) {
  const { ok, status, code, message } = await lockClanCapacity(connection, clanId, checks);
  return ok ? null : { status, body: { success: false, code, message } };
}

// Hồ sơ mới của người được mời: thêm một người và một tài khoản vào dòng họ.
const checkNewMember = (connection, clanId) => checkCapacity(connection, clanId, [ensureCanAddPerson, ensureCanAddAccount]);

// UNIQUE trên email gốc vẫn cho phép khoảng trắng ở đầu trong dữ liệu cũ.
// Đọc tối đa hai hàng để phát hiện trường hợp không xác định được chủ lời mời.
async function lockAccountsByEmail(connection, email) {
  const [rows] = await connection.query(
    "SELECT id, email, person_id, role_id, status, profile_completed FROM accounts WHERE LOWER(TRIM(email)) = ? LIMIT 2 FOR UPDATE",
    [email]
  );
  return rows;
}

// READ COMMITTED không khóa địa chỉ chuẩn còn trống. Khi email cũ khác dạng lưu mới,
// kiểm tra lại sau các lần chờ ghi để có thể hoàn tác cả kích hoạt và liên kết.
async function hasNewEmailConflict(connection, account, email) {
  if (!account || account.email === email) return false;
  const [rows] = await connection.query(
    "SELECT id FROM accounts WHERE email = ? AND id <> ? LIMIT 1 FOR UPDATE",
    [email, account.id]
  );
  return rows.length > 0;
}

function ambiguousAccountEmail() {
  return {
    status: 409,
    body: {
      success: false,
      code: "AMBIGUOUS_ACCOUNT_EMAIL",
      message: "Email này khớp với nhiều tài khoản. Vui lòng liên hệ quản trị viên để kiểm tra.",
    },
  };
}

function checkExpiry(invitation) {
  const deadline = new Date(invitation.expires_at).getTime();
  if (invitation.status === "expired" || !Number.isFinite(deadline) || deadline <= Date.now()) {
    return { status: 410, body: { success: false, message: "Lời mời đã hết hạn." } };
  }
  return null;
}

function invitationStatus(invitation) {
  if (invitation.accepted_at) return "accepted";
  if (invitation.status === "pending" && checkExpiry(invitation)) return "expired";
  return invitation.status;
}

// Kiểm tra lại sau khi chờ khóa tài khoản và dòng họ, ngay trước khi kích hoạt bằng mật khẩu hoặc OAuth.
async function checkInvitedAccount(connection, invitation, account) {
  const refused = await checkAccountAndCapacity(connection, invitation, account);
  return checkExpiry(invitation) || refused;
}

async function checkAccountAndCapacity(connection, invitation, account) {
  // Tài khoản đã dùng được thì lời mời cũ không được đổi vai trò (ví dụ vừa được duyệt làm quản lý mà còn lời mời thành viên).
  if (String(account?.status) === "active" && Number(account.profile_completed) === 1) {
    return { status: 409, body: { success: false, message: "Email này đã có tài khoản. Vui lòng đăng nhập." } };
  }
  if (!invitation.clan_id) return null;
  if (!account?.person_id) return checkNewMember(connection, invitation.clan_id);
  const refused = await checkPersonClan(connection, invitation, account);
  if (refused || String(account.status) === "active") return refused;
  return checkCapacity(connection, invitation.clan_id, [ensureCanAddAccount]);
}

async function checkPersonClan(connection, invitation, account) {
  // Giữ hồ sơ đúng họ từ lúc đối chiếu đến khi ghi xong kích hoạt, kể cả khi đang chuyển họ.
  const [people] = await connection.query("SELECT clan_id FROM people WHERE id = ? LIMIT 1 FOR UPDATE", [account.person_id]);
  const clanId = people[0]?.clan_id;
  // Quyền xem/sửa đi theo dòng họ của hồ sơ, không theo lời mời: họ khác mời thì không được mở khóa tài khoản
  // đang chờ duyệt hoặc đã bị từ chối ở họ này.
  if (clanId == null || Number(clanId) === Number(invitation.clan_id)) return null;
  return {
    status: 409,
    body: {
      success: false,
      code: "ACCOUNT_IN_OTHER_CLAN",
      message: "Email này đã có hồ sơ ở dòng họ khác. Hãy nhờ quản trị viên chuyển dòng họ trước khi nhận lời mời.",
    },
  };
}

module.exports = {
  lockAccountsByEmail, hasNewEmailConflict, ambiguousAccountEmail, invitationStatus,
  beginCapacityTransaction, runInvitationTransaction, checkExpiry, checkInvitedAccount, checkNewMember,
};
