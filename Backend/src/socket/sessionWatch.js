// Token chỉ được kiểm lúc bắt tay, còn kết nối có thể mở cả ngày. Ngắt khi token hết hạn; giữa chừng kiểm lại định kỳ
// để tài khoản bị khóa, đổi mật khẩu, đổi vai trò hoặc chuyển dòng họ không còn nhận sự kiện theo quyền cũ.
// Client tự nối lại một lần bằng token hiện hành (services/socket.js) nên người đổi họ vào đúng phòng mới.
const { authenticateToken, getSocketAuthToken } = require('./socketAuth');

const RECHECK_MS = Number(process.env.SOCKET_RECHECK_MS || 5 * 60 * 1000);

const sameScope = (a, b) => Number(a?.clan_id) === Number(b?.clan_id) && Number(a?.person_id) === Number(b?.person_id);

// true: phiên không còn dùng được. Máy chủ/DB lỗi tạm thời thì giữ kết nối, lần sau kiểm lại.
async function sessionEnded(socket) {
    if (Number(socket.user?.exp) * 1000 <= Date.now()) return true;
    try {
        const { user, context, status } = await authenticateToken(getSocketAuthToken(socket));
        if (!user) return status !== 503;
        return Number(user.role_id) !== Number(socket.user.role_id) || !sameScope(context, socket.accountContext);
    } catch (error) {
        console.error('Socket recheck error:', error.message);
        return false;
    }
}

function watchSession(socket) {
    let timer = null;
    const schedule = () => {
        const untilExpiry = Number(socket.user?.exp) * 1000 - Date.now();
        const delay = Number.isFinite(untilExpiry) ? Math.min(untilExpiry, RECHECK_MS) : RECHECK_MS;
        timer = setTimeout(check, Math.max(delay, 0));
        timer.unref();
    };
    const check = async () => {
        const ended = await sessionEnded(socket);
        if (!socket.connected) return;
        if (ended) socket.disconnect(true);
        else schedule();
    };
    socket.on('disconnect', () => clearTimeout(timer));
    schedule();
}

module.exports = { watchSession };
