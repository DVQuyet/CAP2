// Xử lý lỗi chung ở cuối chuỗi middleware: luôn trả JSON, không lộ stack, câu SQL hay câu báo của thư viện.
// Lỗi nghiệp vụ do mã của ứng dụng tạo (có status 4xx, message tiếng Việt) giữ nguyên câu.
const BODY_MESSAGES = {
    'entity.too.large': 'Dữ liệu gửi lên vượt quá dung lượng cho phép.',
    'entity.parse.failed': 'Dữ liệu gửi lên không đúng định dạng JSON.',
};
const DEFAULT_MESSAGE = 'Yêu cầu không hợp lệ';

function clientMessage(error) {
    if (BODY_MESSAGES[error.type]) return BODY_MESSAGES[error.type];
    // Lỗi do Express và body-parser tạo (http-errors có `expose`, giải mã đường dẫn là URIError): câu tiếng Anh kỹ thuật.
    if ('expose' in error || error instanceof URIError) return DEFAULT_MESSAGE;
    return error.message || DEFAULT_MESSAGE;
}

function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);
    const failure = error instanceof Error ? error : new Error('Lỗi không rõ');
    const declared = Number(failure.status || failure.statusCode);
    const status = declared >= 400 && declared < 600 ? declared : 500;
    if (status >= 500) console.error('Unhandled error:', error);
    return res.status(status).json({
        success: false,
        ...(status < 500 && failure.code === 'CORS_FORBIDDEN' ? { code: failure.code } : {}),
        message: status >= 500 ? 'Lỗi hệ thống, vui lòng thử lại.' : clientMessage(failure),
    });
}

module.exports = { errorHandler };
