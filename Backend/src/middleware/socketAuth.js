// Xác thực kết nối Socket.IO bằng token đăng nhập, cùng quy tắc với verifyToken: tài khoản còn hoạt động, token chưa bị thu hồi.
const db = require('../config/db');
const { verifyJwt } = require('../config/jwt');
const { getAccountAccess, isTokenRevoked } = require('./authMiddleware');

function tokenOf(socket) {
    const authToken = socket.handshake?.auth?.token;
    const header = socket.handshake?.headers?.authorization || '';
    return authToken || (header.startsWith('Bearer ') ? header.slice(7) : null);
}

async function socketAuth(socket, next) {
    try {
        const token = tokenOf(socket);
        if (!token) return next(new Error('Socket JWT is required'));
        const decoded = verifyJwt(token);
        // Token xem ảnh nằm trên URL nên dễ lộ hơn: không được dùng để nghe sự kiện của dòng họ.
        if (decoded.scope) return next(new Error('Socket JWT scope is invalid'));
        const accountId = Number(decoded.id || decoded.account_id);
        if (!Number.isFinite(accountId) || accountId <= 0) return next(new Error('Socket JWT account is invalid'));
        const [rows] = await db.query(
            `SELECT a.id AS account_id, COALESCE(p.id, ac.person_id) AS person_id, COALESCE(p.clan_id, ac.clan_id) AS clan_id
             FROM accounts a
             LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
             LEFT JOIN people p ON p.id = COALESCE(a.person_id, ac.person_id)
             WHERE a.id = ? LIMIT 1`,
            [accountId]
        );
        if (!rows.length) return next(new Error('Socket account not found'));
        const access = await getAccountAccess(accountId);
        if (!access || access.disabled) return next(new Error('Socket account disabled'));
        if (isTokenRevoked(access, decoded)) return next(new Error('Socket JWT revoked'));
        socket.user = { ...decoded, account_id: accountId };
        socket.accountContext = rows[0];
        return next();
    } catch {
        return next(new Error('Socket JWT invalid or expired'));
    }
}

module.exports = { socketAuth };
