// Danh sách "đang xem cây / đang sửa người" gửi cho từng kết nối trong phòng dòng họ, theo quyền của người nhận.
const { canSeeSensitiveRelations } = require('../modules/genealogy/treeVisibility');
const { hiddenPersonIds } = require('../modules/genealogy/hiddenPeople.service');

const entry = (item) => ({ clan_id: Number(item.clan_id), person_id: Number(item.person_id), account_id: Number(item.account_id) });

// Mỗi khóa giữ một dòng (một người mở nhiều tab chỉ hiện một lần).
function listOf(store, clanId, keyOf) {
    const rows = [...store.values()].filter((item) => Number(item.clan_id) === clanId).map(entry);
    return [...new Map(rows.map((item) => [keyOf(item), item])).values()];
}

// Thành viên thường không nhận id người bị ẩn trên cây và id tài khoản của người khác. Dòng của chính mình giữ nguyên
// để giao diện nhận ra. hidden = null: không đọc được danh sách ẩn thì chỉ gửi dòng của chính họ.
function visibleTo(user, items, hidden) {
    if (canSeeSensitiveRelations(user)) return items;
    const own = (item) => item.account_id === Number(user?.account_id);
    return items.filter((item) => own(item) || (hidden && !hidden.has(item.person_id)))
        .map((item) => (own(item) ? item : { clan_id: item.clan_id, person_id: item.person_id }));
}

function createTreePresence({ app, io }) {
    // Dòng họ đang chờ đọc danh sách ẩn: thay đổi đến trong lúc chờ được gộp vào lần gửi đó, vì danh sách dựng sau khi đọc xong.
    const waiting = new Set();

    return async function emitTreePresence(clan) {
        const clanId = Number(clan);
        if (!clanId || waiting.has(clanId)) return;
        waiting.add(clanId);
        const hidden = await hiddenPersonIds(clanId).catch((error) => {
            console.error('tree presence error:', error.message);
            return null;
        });
        waiting.delete(clanId);
        const online = listOf(app.locals.treeOnline, clanId, (item) => item.person_id);
        const editing = listOf(app.locals.treeEditing, clanId, (item) => `${item.person_id}:${item.account_id}`);
        for (const socketId of io.sockets.adapter.rooms.get(`clan_${clanId}`) || []) {
            const socket = io.sockets.sockets.get(socketId);
            socket?.emit('family_tree_online_users', { clan_id: clanId, users: visibleTo(socket.user, online, hidden) });
            socket?.emit('family_tree_editing_users', { clan_id: clanId, users: visibleTo(socket.user, editing, hidden) });
        }
    };
}

module.exports = { createTreePresence };
