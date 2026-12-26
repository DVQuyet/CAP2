// Giới hạn số người/tài khoản của gói dịch vụ, đếm khi đang giữ khóa dòng họ.
// Kiểm ngoài khóa thì hai lượt thêm cùng lúc cùng thấy còn một chỗ và cùng lọt qua.
// Gọi trong withRelationTransaction (READ COMMITTED) để lần đếm sau khi chờ khóa thấy dữ liệu vừa ghi.
const members = require('./member.repository');

// Trả { ok: true } hoặc kết quả không đạt đầu tiên { ok: false, status, code, message, billing }.
async function lockClanCapacity(conn, clanId, checks) {
    const [clans] = await members.findClan(conn, clanId);
    if (!clans.length) return { ok: false, status: 400, message: 'Dòng họ không tồn tại' };
    for (const check of checks) {
        const result = await check(clanId, conn);
        if (!result.ok) return result;
    }
    return { ok: true };
}

module.exports = { lockClanCapacity };
