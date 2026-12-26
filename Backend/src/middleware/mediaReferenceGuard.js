// Chặn việc gắn file của người khác vào dữ liệu của mình. Quyền xem file suy được từ dữ liệu đang dùng file
// (mediaReferences), nên nếu cho ghi id/URL tùy ý thì ai cũng tự mở được file của dòng họ khác.
const fs = require('node:fs');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../config/jwt');
const { resourceOf } = require('../shared/utils/mediaReferences');
const { resolveLocalUploadPath } = require('../shared/utils/uploadPaths');
const { viewer, canRead, findMediaFile } = require('../shared/utils/mediaAccess');

const ID_FIELD = /(?:^|_)media_id$/;
const URL_FIELD = /(?:^|_)(?:avatar|image|media)_url$/;
const MAX_DEPTH = 4;
const MAX_REFERENCES = 50;

// Token xem ảnh của người gửi không được lưu vào dữ liệu người khác đọc.
const withoutToken = (url) => url.replace(/([?&])token=[^&#]*(&?)/g, (_, lead, more) => (more ? lead : '')).replace(/\?(?=#|$)/, '');

function collect(body, found = new Map(), depth = 0) {
    if (!body || typeof body !== 'object' || depth > MAX_DEPTH) return found;
    for (const [key, value] of Object.entries(body)) {
        if (ID_FIELD.test(key)) {
            // Mảng [5] cũng được Number() ở nơi ghi đọc thành 5 nên kiểm theo cùng cách.
            const mediaId = Number(value);
            if (Number.isSafeInteger(mediaId) && mediaId > 0) found.set(`media:${mediaId}`, { mediaId });
        } else if (URL_FIELD.test(key)) {
            const url = String(value ?? '').trim();
            const resource = resourceOf(url);
            if (!resource) continue;
            body[key] = withoutToken(url);
            // Ảnh ở máy chủ khác cũng có thể có đường dẫn /uploads/...: chỉ kiểm khi file có thật ở đây.
            if (resource.upload && !fs.existsSync(resolveLocalUploadPath(url) || '')) continue;
            found.set(resource.mediaId ? `media:${resource.mediaId}` : `upload:${resource.upload}`, resource);
        } else if (value && typeof value === 'object') {
            collect(value, found, depth + 1);
        }
    }
    return found;
}

// Đăng nhập hợp lệ nhưng tài khoản đang chờ duyệt/bị khóa: viewer trả null dù route có thể vẫn cho ghi (/api/me/profile).
function hasSignedToken(req) {
    try {
        return Boolean(jwt.verify(/^Bearer (\S+)$/i.exec(req.headers.authorization || '')?.[1], getJwtSecret()));
    } catch { return false; }
}

module.exports = async function mediaReferenceGuard(req, res, next) {
    if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return next();
    const reject = () => res.status(403).json({
        success: false, code: 'MEDIA_FORBIDDEN', message: 'Bạn không có quyền dùng ảnh hoặc tệp này. Vui lòng tải tệp lên lại.',
    });
    try {
        const resources = [...collect(req.body).values()];
        if (!resources.length) return next();
        if (resources.length > MAX_REFERENCES) return reject();
        const user = await viewer(req);
        // Chưa đăng nhập hoặc token hỏng: để verifyToken của route trả đúng mã lỗi đăng nhập.
        if (!user) return hasSignedToken(req) ? reject() : next();
        for (const resource of resources) {
            const file = resource.mediaId ? await findMediaFile(resource.mediaId) : null;
            if (!await canRead(user, resource, file)) return reject();
        }
        return next();
    } catch (error) {
        return next(error);
    }
};
