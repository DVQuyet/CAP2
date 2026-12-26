// Quy tắc xem file dùng chung cho /api/media/:id và /uploads/*:
// 1. admin và người tải file lên: được xem;
// 2. người cùng dòng họ với file: ảnh đại diện xem được ngay; ảnh bài viết và loại "other" (kỷ niệm, minh chứng quỹ, QR)
//    chỉ quản lý xem được ngay, thành viên phải thấy được dòng dữ liệu đang dùng file (bài chờ duyệt thì chưa thấy);
// 3. còn lại: xem được khi thấy một dòng dữ liệu trong họ mình đang dùng file (mediaReferences.js).
// Người ngoài họ và người chưa đăng nhập chỉ xem được ảnh đang hiện trên trang chủ công khai.
// Bước 3 an toàn vì middleware/mediaReferenceGuard không cho gắn file mình không xem được.
const jwt = require('jsonwebtoken');
const db = require('../../config/db');
const { getJwtSecret } = require('../../config/jwt');
const { authenticateMediaToken, getAccountAccess, isTokenRevoked } = require('../../middleware/authMiddleware');
const { isAdmin, isManager } = require('../../config/permissions');
const { resourceOf, isReferencedFor } = require('./mediaReferences');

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

async function membership(user) {
    const [rows] = await db.query(
        `SELECT COALESCE(a.person_id, ac.person_id) AS person_id, p.clan_id AS person_clan, ac.clan_id AS account_clan
         FROM accounts a
         LEFT JOIN people p ON p.id = a.person_id
         LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
         WHERE a.id = ?`,
        [user.id]
    );
    const clanIds = [...new Set(rows.flatMap((row) => [row.person_clan, row.account_clan]).map(Number))].filter((id) => id > 0);
    return { accountId: user.id, personId: Number(rows[0]?.person_id) || null, clanIds, manager: isManager(user) };
}

// Loại file có thể chưa được duyệt hoặc riêng tư: cùng họ chưa đủ để thành viên thường xem.
const NEEDS_REFERENCE = new Set(['other', 'post_image']);

// file: dòng media_files (owner_account_id, clan_id, usage_type), bỏ trống với file trong /uploads.
async function canRead(user, resource, file = null) {
    if (!user || !resource) return false;
    if (isAdmin(user)) return true;
    if (file && Number(file.owner_account_id) === user.id) return true;
    const who = await membership(user);
    if (who.clanIds.includes(Number(file?.clan_id)) && (who.manager || !NEEDS_REFERENCE.has(file.usage_type))) return true;
    return isReferencedFor(resource, who);
}

async function findMediaFile(mediaId) {
    const [rows] = await db.query(
        'SELECT owner_account_id, clan_id, usage_type, original_filename FROM media_files WHERE id = ? LIMIT 1', [mediaId]
    );
    return rows[0] || null;
}

const hostOf = (url) => { try { return new URL(url).host; } catch { return null; } };

// Chỉ quản trị viên sửa trang chủ. Không suy ra quyền công khai từ usage_type hay từ tên file.
// So host mà không so http/https: sau proxy, URL đã lưu và request có thể khác giao thức.
async function publishedImage(req, resource) {
    const hosts = [req.get('host'), hostOf(process.env.BACKEND_PUBLIC_URL)];
    try {
        const [rows] = await db.query(
            `SELECT image_url FROM landing_sections WHERE is_visible = 1 AND image_url IS NOT NULL
             UNION ALL
             SELECT i.image_url FROM landing_items i JOIN landing_sections s ON s.id = i.section_id
             WHERE i.is_visible = 1 AND s.is_visible = 1 AND s.items_custom = 1 AND i.image_url IS NOT NULL`
        );
        return rows.some(({ image_url: url }) => {
            if (/^https?:/i.test(url) && !hosts.includes(hostOf(url))) return false;
            const published = resourceOf(url);
            return Boolean(published) && published.mediaId === resource.mediaId && published.upload === resource.upload;
        });
    } catch (error) {
        if (error.code === 'ER_NO_SUCH_TABLE' || error.code === 'ER_BAD_FIELD_ERROR') return false;
        throw error;
    }
}

module.exports = { viewer, canRead, findMediaFile, publishedImage };
