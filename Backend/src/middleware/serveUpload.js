const { resolveLocalUploadPath } = require('../shared/utils/uploadPaths');
const { viewer, publishedImage } = require('../shared/utils/mediaAccess');
const { streamFile } = require('../shared/utils/diskMedia');
const { isAdmin } = require('../config/permissions');

// File cũ trên đĩa không có thông tin chủ sở hữu đáng tin cậy.
module.exports = function serveUpload(root) {
    return async (req, res, next) => {
        if (!['GET', 'HEAD'].includes(req.method)) return next();
        try {
            const pathname = '/uploads' + req.path;
            const location = resolveLocalUploadPath(pathname, root);
            if (!location) return res.sendStatus(404);
            const admin = isAdmin(await viewer(req));
            if (!admin && !await publishedImage(req, pathname)) return res.sendStatus(404);
            return await streamFile(res, location, { publicImage: !admin });
        } catch (error) {
            return next(error);
        }
    };
};
