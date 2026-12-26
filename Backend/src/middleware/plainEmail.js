// Đường quên mật khẩu và đăng ký chỉ nhận email gồm ký tự ASCII in được.
// Cột accounts.email so sánh không phân biệt dấu (utf8mb4_unicode_ci): email có ký tự có dấu vẫn khớp tài khoản khác,
// trong khi thư gửi đi lại tới đúng địa chỉ vừa gõ. Không chặn ở đăng nhập để không khóa tài khoản cũ lỡ có ký tự lạ.
const PLAIN = /^[\x21-\x7e]*$/;
const isPlainEmail = (value) => PLAIN.test(String(value ?? '').trim());

function requirePlainEmail(req, res, next) {
    const email = req.body?.email;
    // Bỏ trống hoặc sai kiểu: schema của route trả lỗi sẵn có.
    if (typeof email !== 'string' || PLAIN.test(email.trim())) return next();
    return res.status(400).json({
        success: false,
        code: 'EMAIL_INVALID',
        message: 'Email không hợp lệ. Email chỉ gồm chữ không dấu, số và các ký tự như . _ - @',
    });
}

module.exports = { requirePlainEmail, isPlainEmail };
