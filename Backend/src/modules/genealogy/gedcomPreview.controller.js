const multer = require('multer');
const { resolveManagedClanId } = require('../manager/managerClan.service');
const { isAdmin } = require('../../config/permissions');
const { MAX_BYTES, GedcomError } = require('./gedcomParser');
const { previewGedcom } = require('./gedcomPreview.service');

const single = multer({ storage: multer.memoryStorage(), limits: {
    fileSize: MAX_BYTES + 1, files: 1, fields: 1, fieldSize: 32, parts: 3,
} }).single('file');

function receiveGedcom(req, res, next) {
    single(req, res, (error) => {
        if (!error) return next();
        if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ code: 'FILE_LIMIT', message: 'Tệp vượt giới hạn 5 MiB.' });
        return res.status(400).json({ code: 'UPLOAD', message: 'Cần tải một tệp GEDCOM ở trường file.' });
    });
}

async function preview(req, res) {
    try {
        const targets = [req.body?.clan_id, req.query.clan_id].filter((v) => v !== undefined);
        if (targets.some((v) => typeof v !== 'string' || !/^[1-9]\d*$/.test(v) || !Number.isSafeInteger(Number(v))) ||
            (isAdmin(req.user) && !targets.length)) {
            return res.status(400).json({ message: 'Cần chọn mã dòng họ hợp lệ.' });
        }
        const clanId = await resolveManagedClanId(req, { clan_id: targets[0] });
        if (!clanId) return res.status(404).json({ message: 'Không tìm thấy dòng họ.' });
        if (targets.some((v) => Number(v) !== Number(clanId))) return res.status(403).json({ message: 'Sai phạm vi dòng họ.' });
        if (!req.file || !/\.ged$/i.test(req.file.originalname)) return res.status(400).json({ message: 'Cần chọn tệp .ged.' });
        return res.set('Cache-Control', 'no-store').json(await previewGedcom(req.file.buffer, Number(clanId)));
    } catch (error) {
        if (error instanceof GedcomError) return res.status(error.status).json(error.problem);
        return res.status(500).json({ message: 'Không thể tạo bản xem trước GEDCOM.' });
    }
}

module.exports = { receiveGedcom, preview };
