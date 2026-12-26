const jwt = require('jsonwebtoken');
const db = require('../../config/db');
const { getJwtSecret } = require('../../config/jwt');
const { authenticateMediaToken, getAccountAccess, isTokenRevoked } = require('../../middleware/authMiddleware');
const { isAdmin } = require('../../config/permissions');

async function viewer(req) {
    const header = req.headers.authorization;
    if (!header) {
        const token = req.query.token;
        return typeof token === 'string' && await authenticateMediaToken(req, token) ? req.user : null;
    }
    let decoded;
    try {
        decoded = jwt.verify(/^Bearer (\S+)$/i.exec(header)?.[1], getJwtSecret());
    } catch { return null; }
    const id = Number(decoded.id || decoded.account_id);
    if (decoded.scope || !Number.isSafeInteger(id) || id <= 0) return null;
    const state = await getAccountAccess(id);
    if (!state || state.disabled || isTokenRevoked(state, decoded)) return null;
    return { id, role_id: state.roleId };
}

async function canRead(user, file) {
    if (!user) return false;
    if (isAdmin(user)) return true;
    if (file.clan_id == null) return Number(file.owner_account_id) === user.id;
    const [rows] = await db.query(
        `SELECT 1 FROM accounts a
         LEFT JOIN people p ON p.id = a.person_id
         LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
         WHERE a.id = ? AND (p.clan_id = ? OR ac.clan_id = ?) LIMIT 1`,
        [user.id, file.clan_id, file.clan_id]
    );
    return rows.length > 0;
}

// Chỉ quản trị viên sửa trang chủ. Không suy ra quyền công khai từ usage_type hay từ tên file.
async function publishedImage(req, pathname) {
    const origin = String(process.env.BACKEND_PUBLIC_URL || (req.protocol + '://' + req.get('host'))).replace(/\/$/, '');
    try {
        const [rows] = await db.query(
            `SELECT image_url FROM landing_sections WHERE is_visible = 1 AND image_url IS NOT NULL
             UNION ALL
             SELECT i.image_url FROM landing_items i JOIN landing_sections s ON s.id = i.section_id
             WHERE i.is_visible = 1 AND s.is_visible = 1 AND s.items_custom = 1 AND i.image_url IS NOT NULL`
        );
        return rows.some(({ image_url }) => {
            const resource = image_url?.split(/[?#]/, 1)[0];
            return resource === pathname || resource === origin + pathname;
        });
    } catch (error) {
        if (error.code === 'ER_NO_SUCH_TABLE' || error.code === 'ER_BAD_FIELD_ERROR') return false;
        throw error;
    }
}

module.exports = { viewer, canRead, publishedImage };
