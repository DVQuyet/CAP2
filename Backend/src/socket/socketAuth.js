// Xác thực kết nối Socket.IO lúc bắt tay.
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { getJwtSecret } = require('../config/jwt');
const { getAccountAccess, isTokenRevoked } = require('../middleware/authMiddleware');

const getSocketAuthToken = (socket) => {
    const authToken = socket.handshake?.auth?.token;
    const header = socket.handshake?.headers?.authorization || '';
    return authToken || (header.startsWith('Bearer ') ? header.slice(7) : null);
};

const authenticateSocket = async (socket, next) => {
    try {
        const token = getSocketAuthToken(socket);
        if (!token) return next(new Error('Socket JWT is required'));
        const secret = getJwtSecret();
        const decoded = jwt.verify(token, secret);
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
        next();
    } catch (error) {
        next(new Error('Socket JWT invalid or expired'));
    }
};

module.exports = { authenticateSocket };
