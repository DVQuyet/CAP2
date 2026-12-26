// Đổi dòng họ của một người: families/children gắn với một dòng họ, nên người còn cha mẹ, vợ chồng hoặc con
// trong cây mà bị chuyển đi thì quan hệ vắt qua hai họ, cả hai cây đều không hiển thị và không sửa được nữa.
const { hasRelations } = require('./treePerson.repository');

const MESSAGE = 'Người này còn quan hệ cha mẹ, vợ chồng hoặc con trong cây của dòng họ hiện tại. Hãy gỡ các quan hệ đó trước khi chuyển dòng họ.';

// Trả thông báo lỗi, hoặc null nếu được phép. connection: truyền vào khi đang trong transaction.
async function clanMoveError(personId, currentClanId, nextClanId, connection) {
    if (currentClanId == null || Number(currentClanId) === Number(nextClanId ?? 0)) return null;
    return await hasRelations(personId, connection) ? MESSAGE : null;
}

module.exports = { clanMoveError };
