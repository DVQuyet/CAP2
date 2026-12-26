// Xác thực kết nối Socket.IO lúc bắt tay.
const db = require('../config/db');
const { checkLoginToken } = require('../middleware/authMiddleware');

const getSocketAuthToken = (socket) => {
    const authToken = socket.handshake?.auth?.token;
    const header = socket.handshake?.headers?.authorization || '';
    return authToken || (header.startsWith('Bearer ') ? header.slice(7) : null);
};

// Người và dòng họ hiện tại của tài khoản: quyết định phòng clan_<id> mà kết nối được vào.
// Cùng thứ tự với API (memberAccount.helpers.getAccountContext): hồ sơ chính trước, rồi liên kết có id nhỏ nhất.
async function findSocketContext(accountId) {
    const [rows] = await db.query(
        `SELECT a.id AS account_id, COALESCE(p.id, ac.person_id) AS person_id, COALESCE(p.clan_id, ac.clan_id) AS clan_id
         FROM accounts a
         LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
         LEFT JOIN people p ON p.id = COALESCE(a.person_id, ac.person_id)
         WHERE a.id = ?
         ORDER BY ac.id ASC
         LIMIT 1`,
        [accountId]
    );
    return rows[0] || null;
}

// Cùng một phép kiểm với API (authMiddleware.checkLoginToken): token media, tài khoản bị khóa/chờ duyệt,
// token đã thu hồi đều bị từ chối. Trả { user, context } hoặc { status, message }.
async function authenticateToken(token) {
    if (!token) return { status: 401, message: 'Socket JWT is required' };
    const { user, status, code } = await checkLoginToken(token);
    if (!user) return { status, message: `Socket JWT rejected: ${code || 'UNAVAILABLE'}` };
    // API cho qua token không gắn tài khoản (đăng ký social) để checkRole chặn; socket thì phải có tài khoản.
    const accountId = Number(user.id);
    if (!Number.isInteger(accountId) || accountId <= 0) return { status: 401, message: 'Socket JWT account is invalid' };
    const context = await findSocketContext(accountId);
    if (!context) return { status: 401, message: 'Socket account not found' };
    return { user: { ...user, account_id: accountId }, context };
}

const authenticateSocket = async (socket, next) => {
    try {
        const { user, context, message } = await authenticateToken(getSocketAuthToken(socket));
        if (!user) return next(new Error(message));
        socket.user = user;
        socket.accountContext = context;
        return next();
    } catch (error) {
        console.error('Socket authentication error:', error.message);
        return next(new Error('Socket authentication unavailable'));
    }
};

module.exports = { authenticateSocket, authenticateToken, getSocketAuthToken };
