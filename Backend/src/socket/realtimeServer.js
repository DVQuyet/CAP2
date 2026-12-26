// Phòng account_<id>, clan_<id> và trạng thái "đang xem cây / đang sửa người" của các kết nối Socket.IO.
const db = require('../config/db');
const { can } = require('../config/permissions');
const { getActiveTreeEditSession } = require('../shared/utils/treeEditPermissions');
const { authenticateSocket } = require('./socketAuth');
const { watchSession } = require('./sessionWatch');
const { createTreePresence } = require('./treePresence');

const treeSocketKey = (clanId, personId, socketId) => `${Number(clanId)}:${Number(personId)}:${socketId}`;

// Dữ liệu client gửi có thể là bất cứ gì (null, chuỗi, đối tượng không đổi được ra số). Lỗi ném ra trong handler
// socket.io không có ai bắt và làm dừng cả tiến trình, nên chỉ nhận số hoặc chuỗi. Không hợp lệ thì trả null.
function readPersonId(data) {
    const value = data?.person_id || data?.personId;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

// Chỉ người đang sửa được người này mới báo "đang sửa": quản lý, hoặc thành viên có khóa sửa tạm còn hạn bao gồm người đó.
async function canEditPerson(user, personId) {
    if (can(user, 'tree.editAll')) return true;
    const session = await getActiveTreeEditSession(user.account_id);
    return Boolean(session?.allowedNodeIds.includes(personId));
}

function readIdentity(socket) {
    const context = socket.accountContext || {};
    return {
        accountId: Number(context.account_id || socket.user?.account_id),
        clanId: Number(context.clan_id),
        personId: Number(context.person_id),
    };
}

function joinRooms(server, socket, { accountId, clanId, personId }) {
    const { app } = server;
    if (accountId) {
        app.locals.onlineUsers[accountId] = socket.id;
        socket.join(`account_${accountId}`);
    }

    if (Number.isFinite(clanId) && clanId > 0) {
        socket.join(`clan_${clanId}`);
        if (Number.isFinite(personId) && personId > 0) {
            app.locals.treeOnline.set(treeSocketKey(clanId, personId, socket.id), {
                clan_id: clanId,
                person_id: personId,
                account_id: accountId,
                socket_id: socket.id,
            });
        }
        server.emitTreePresence(clanId);
    }
}

function leaveRooms(server, socket, { clanId }) {
    const { app } = server;
    for (const id in app.locals.onlineUsers) {
        if (app.locals.onlineUsers[id] === socket.id) {
            delete app.locals.onlineUsers[id];
            break;
        }
    }

    if (Number.isFinite(clanId) && clanId > 0) {
        for (const key of [...app.locals.treeOnline.keys()]) {
            if (key.endsWith(`:${socket.id}`)) app.locals.treeOnline.delete(key);
        }
        for (const key of [...app.locals.treeEditing.keys()]) {
            if (key.endsWith(`:${socket.id}`)) app.locals.treeEditing.delete(key);
        }
        server.emitTreePresence(clanId);
    }
}

// Không xử lý 'family_tree_leave' (bản giao diện cũ còn gửi): clan_<id> là phòng chung của bảng tin, lịch và cây.
function registerEditingHandlers(server, socket, { accountId, clanId }) {
    const { app } = server;
    // Người mà kết nối này muốn báo đang sửa. Truy vấn DB xong mới ghi trạng thái, nên phải xem lại ý định:
    // socket có thể đã ngắt hoặc người dùng đã thôi sửa trong lúc chờ, ghi muộn sẽ treo trạng thái "đang sửa".
    const wanted = new Set();
    socket.on('person_editing_start', async (data) => {
        try {
            const targetPersonId = readPersonId(data);
            if (!targetPersonId || !Number.isFinite(clanId) || clanId <= 0) return;
            wanted.add(targetPersonId);
            const [targetRows] = await db.query('SELECT id FROM people WHERE id = ? AND clan_id = ? LIMIT 1', [targetPersonId, clanId]);
            if (!targetRows.length || !await canEditPerson(socket.user, targetPersonId)) return;
            if (!socket.connected || !wanted.has(targetPersonId)) return;
            app.locals.treeEditing.set(treeSocketKey(clanId, targetPersonId, socket.id), {
                clan_id: clanId,
                person_id: targetPersonId,
                account_id: accountId,
                socket_id: socket.id,
            });
            server.emitTreePresence(clanId);
        } catch (error) {
            console.error('person_editing_start error:', error.message);
        }
    });

    socket.on('person_editing_stop', (data) => {
        const targetPersonId = readPersonId(data);
        if (!targetPersonId || !Number.isFinite(clanId) || clanId <= 0) return;
        wanted.delete(targetPersonId);
        app.locals.treeEditing.delete(treeSocketKey(clanId, targetPersonId, socket.id));
        server.emitTreePresence(clanId);
    });
}

function handleConnection(server, socket) {
    const identity = readIdentity(socket);
    const { accountId, clanId } = identity;
    joinRooms(server, socket, identity);

    socket.on('register_user', () => {
        if (accountId) socket.join(`account_${accountId}`);
        if (Number.isFinite(clanId) && clanId > 0) socket.join(`clan_${clanId}`);
    });

    socket.on('family_tree_join', () => {
        if (!Number.isFinite(clanId) || clanId <= 0) return;
        socket.join(`clan_${clanId}`);
        server.emitTreePresence(clanId);
    });

    registerEditingHandlers(server, socket, identity);
    socket.on('disconnect', () => leaveRooms(server, socket, identity));
    watchSession(socket);
}

function setupRealtime(app, io) {
    io.use(authenticateSocket);
    const server = { app, io, emitTreePresence: createTreePresence({ app, io }) };
    io.on('connection', (socket) => handleConnection(server, socket));
}

module.exports = { setupRealtime };
