const multer = require('multer');
const { uploadType } = require('../shared/utils/fileTypes');
const { UPLOAD_LIMITS, limitFor, tooLargeBody } = require('../config/uploadLimits');

// Một số JWT đăng ký chưa gắn tài khoản vẫn đi qua verifyToken.
function requireUploadAccount(req, res, next) {
    if (Number.isSafeInteger(req.user?.id) && req.user.id > 0) return next();
    return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để tải tệp.' });
}

// Cột original_filename dài 255 ký tự: cắt phần giữa, giữ đuôi tệp.
const fitName = (name) => (name.length > 255 ? name.slice(0, 235) + name.slice(-20) : name);

// errors.overLimit(body): mức báo cho người dùng khi tệp vượt mức nhận chung (chưa đọc được loại tệp).
// check(file, body) trả null khi nhận, 'invalid' khi sai định dạng, số byte giới hạn khi quá cỡ.
function receiveOne(field, fileSize, check, errors = {}) {
    if (!(fileSize >= 1)) throw new Error('Giới hạn tải tệp không hợp lệ');
    const limit = Math.floor(fileSize); // cấu hình dạng 2.3 MB cho ra số byte lẻ
    const single = multer({
        storage: multer.memoryStorage(),
        defParamCharset: 'utf8', // trình duyệt gửi tên tệp dạng UTF-8; mặc định latin1 làm hỏng chữ có dấu
        limits: { fileSize: limit, files: 1, fields: 8, fieldSize: 4096, parts: 10 },
    }).single(field);

    return [requireUploadAccount, function receive(req, res, next) {
        single(req, res, (error) => {
            if (req.file) req.file.originalname = fitName(req.file.originalname);
            const problem = error?.code === 'LIMIT_FILE_SIZE' ? errors.overLimit?.(req.body) ?? limit
                : (error || !req.file ? 'invalid' : check(req.file, req.body));
            if (!problem) return next();
            return problem !== 'invalid'
                ? res.status(errors.limitStatus || 413).json(errors.limit ? { success: false, message: errors.limit } : tooLargeBody(problem))
                : res.status(400).json({ success: false, message: errors.invalid || 'Vui lòng chọn một tệp đúng định dạng.' });
        });
    }];
}

const usageOf = (body) => body?.usage_type || body?.usageType;

function receiveMedia(field, fileSize, audioOnly = false) {
    return receiveOne(field, fileSize, (file, body) => {
        const type = uploadType(file.originalname, file.buffer, audioOnly);
        if (!type) return 'invalid';
        // Ảnh đại diện hiện hàng trăm cái trên cây: chỉ nhận ảnh, giới hạn riêng.
        const usage = usageOf(body);
        if (/^(pending_)?avatar$/.test(usage) && !type.startsWith('image/')) return 'invalid';
        const limit = audioOnly ? fileSize : limitFor(type, usage);
        if (file.size > limit) return limit;
        file.mimetype = type;
        return null;
    }, { overLimit: (body) => (audioOnly ? null : Math.min(Math.floor(fileSize), limitFor('', usageOf(body)))) });
}

const isXlsx = (file) => /\.xlsx$/i.test(file.originalname) && file.buffer.subarray(0, 4).toString('hex') === '504b0304';

const receiveFundExcel = receiveOne('file', UPLOAD_LIMITS.spreadsheet, (file) => (isXlsx(file) ? null : 'invalid'), {
    limitStatus: 400,
    limit: 'File Excel vượt quá 5 MB. Vui lòng chia nhỏ file rồi nhập lại.',
    invalid: 'Không nhận được file. Vui lòng chọn một file Excel .xlsx.',
});

module.exports = { requireUploadAccount, receiveMedia, receiveFundExcel };
