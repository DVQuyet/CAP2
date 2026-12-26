// Đổi dòng họ của một người: families/children gắn với một dòng họ, nên người còn cha mẹ, vợ chồng hoặc con
// trong cây mà bị chuyển đi thì quan hệ vắt qua hai họ, cả hai cây đều không hiển thị và không sửa được nữa.
const { ensureCanAddAccount, ensureCanAddPerson } = require('../manager/common.service');
const { lockClanCapacity } = require('../manager/clanCapacity.service');
const { findClan } = require('../manager/member.repository');
const { hasActiveAccount, hasRelations } = require('./treePerson.repository');

const MESSAGE = 'Người này còn quan hệ cha mẹ, vợ chồng hoặc con trong cây của dòng họ hiện tại. Hãy gỡ các quan hệ đó trước khi chuyển dòng họ.';

// Trả thông báo lỗi, hoặc null nếu được phép. connection: truyền vào khi đang trong transaction.
async function clanMoveError(personId, currentClanId, nextClanId, connection) {
    if (currentClanId == null || Number(currentClanId) === Number(nextClanId ?? 0)) return null;
    return await hasRelations(personId, connection) ? MESSAGE : null;
}

const clanIdOrNull = (value) => (value == null ? null : Number(value));

// Kiểm việc chuyển dòng họ trong transaction ghi: khóa cả hai họ, không còn quan hệ, họ đích tồn tại và gói còn chỗ.
// accountActive: người này có tài khoản đăng nhập đang dùng không; bỏ trống thì đọc từ database.
// Trả { ok: true } hoặc { ok: false, status, code?, message, billing? }.
async function checkClanMove(conn, personId, currentClanId, nextClanId, { accountActive } = {}) {
    const from = clanIdOrNull(currentClanId);
    const to = clanIdOrNull(nextClanId);
    if (from === to) return { ok: true };
    // Khóa theo id tăng dần để hai lượt chuyển ngược chiều không khóa chéo nhau.
    for (const clanId of [from, to].filter(Boolean).sort((a, b) => a - b)) await findClan(conn, clanId);
    const message = await clanMoveError(personId, from, to, conn);
    if (message) return { ok: false, status: 400, message };
    if (to === null) return { ok: true };
    const usesAccount = accountActive ?? await hasActiveAccount(personId, conn);
    return lockClanCapacity(conn, to, usesAccount ? [ensureCanAddPerson, ensureCanAddAccount] : [ensureCanAddPerson]);
}

const MOVE_AND_LINK_MESSAGE = 'Không thể vừa chuyển dòng họ vừa đổi quan hệ trong cùng một lần lưu. '
    + 'Hãy chuyển dòng họ trước, rồi thêm quan hệ trong cây của dòng họ mới.';

// Bản nháp quan hệ luôn thuộc dòng họ cũ: ghi cả hai thì người ở họ mới còn gia đình lại nằm ở họ cũ.
// Gọi sau khi áp body lên bản nháp, trước khi ghi. Trả kết quả cùng dạng với checkClanMove.
function checkMoveWithoutLinks(draft, currentClanId, nextClanId) {
    if (clanIdOrNull(currentClanId) === clanIdOrNull(nextClanId) || !draft.touchedFamilies.size) return { ok: true };
    return { ok: false, status: 400, code: 'CLAN_MOVE_WITH_RELATIONS', message: MOVE_AND_LINK_MESSAGE };
}

module.exports = { checkClanMove, checkMoveWithoutLinks };
