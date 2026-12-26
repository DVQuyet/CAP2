// Giới hạn số người/tài khoản của gói dịch vụ, đếm khi đang giữ khóa dòng họ.
// Kiểm ngoài khóa thì hai lượt thêm cùng lúc cùng thấy còn một chỗ và cùng lọt qua.
// Gọi trong withRelationTransaction (READ COMMITTED) để lần đếm sau khi chờ khóa thấy dữ liệu vừa ghi.
const { ensureCanAddPerson } = require('./common.service');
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

// Thêm nhiều người một lượt (nhập tệp): như ensureCanAddPerson nhưng cho biết vượt bao nhiêu người (overBy).
async function checkAddPeople(conn, clanId, count) {
    if (count <= 0) return { ok: true, overBy: 0 };
    const single = await ensureCanAddPerson(clanId, conn);
    if (!single.ok && single.code !== 'PERSON_LIMIT_REACHED') return single;
    const { plan_name, person_limit, current_people } = single.billing;
    const overBy = Math.max(0, Number(current_people) + count - Number(person_limit)) || 0;
    if (!overBy) return { ok: true, overBy, billing: single.billing };
    return {
        ok: false, status: 403, code: 'PERSON_LIMIT_REACHED', overBy, billing: single.billing,
        message: `Gói ${plan_name} chỉ cho phép tối đa ${person_limit} người, dòng họ đang có ${current_people} người. `
            + `Tạo mới ${count} người sẽ vượt ${overBy} người.`,
    };
}

module.exports = { lockClanCapacity, checkAddPeople };
