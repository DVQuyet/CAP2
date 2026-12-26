const { resolveLocalUploadPath, uploadRelativePath } = require('../shared/utils/uploadPaths');
const { viewer, canRead, publishedImage } = require('../shared/utils/mediaAccess');
const { streamFile } = require('../shared/utils/diskMedia');

// File cũ trên đĩa không ghi chủ sở hữu: suy từ hồ sơ, bài viết, kỷ niệm đang dùng file (mediaReferences).
module.exports = function serveUpload(root) {
    return async (req, res, next) => {
        if (!['GET', 'HEAD'].includes(req.method)) return next();
        try {
            const pathname = '/uploads' + req.path;
            const location = resolveLocalUploadPath(pathname, root);
            if (!location) return res.sendStatus(404);
            const resource = { upload: uploadRelativePath(pathname) };
            const allowed = await canRead(await viewer(req), resource);
            if (!allowed && !await publishedImage(req, resource)) return res.sendStatus(404);
            return await streamFile(res, location, { publicImage: !allowed });
        } catch (error) {
            return next(error);
        }
    };
};
