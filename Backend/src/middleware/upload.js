const multer = require('multer');
const { verifiedType } = require('../shared/utils/fileTypes');

// Một số JWT đăng ký chưa gắn tài khoản vẫn đi qua verifyToken.
function requireUploadAccount(req, res, next) {
    if (Number.isSafeInteger(req.user?.id) && req.user.id > 0) return next();
    return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để tải tệp.' });
}

function receiveOne(field, fileSize, validate, errors = {}) {
    if (!Number.isSafeInteger(fileSize) || fileSize < 1) throw new Error('Giới hạn tải tệp không hợp lệ');
    const single = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize, files: 1, fields: 8, fieldSize: 4096, parts: 10 },
    }).single(field);

    return [requireUploadAccount, function receive(req, res, next) {
        single(req, res, error => {
            if (error?.code === 'LIMIT_FILE_SIZE') {
                return res.status(errors.limitStatus || 413).json({
                    success: false, message: errors.limit || 'Tệp vượt quá dung lượng cho phép.',
                });
            }
            if (error || !req.file || !validate(req.file)) {
                return res.status(400).json({ success: false, message: errors.invalid || 'Vui lòng chọn một tệp đúng định dạng.' });
            }
            next();
        });
    }];
}

function receiveMedia(field, fileSize, audioOnly = false) {
    return receiveOne(field, fileSize, file => {
        const type = verifiedType(file.originalname, file.buffer, audioOnly);
        if (!type || type === 'application/pdf') return false;
        file.mimetype = type;
        return true;
    });
}

const receiveFundExcel = receiveOne('file', 5 * 1024 * 1024,
    file => /\.xlsx$/i.test(file.originalname) && file.buffer.subarray(0, 4).toString('hex') === '504b0304',
    {
        limitStatus: 400,
        limit: 'File Excel vượt quá 5 MB. Vui lòng chia nhỏ file rồi nhập lại.',
        invalid: 'Không nhận được file. Vui lòng chọn một file Excel .xlsx.',
    });

module.exports = { requireUploadAccount, receiveMedia, receiveFundExcel };
