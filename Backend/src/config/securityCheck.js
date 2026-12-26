// Cảnh báo khi khởi động nếu cấu hình bảo mật còn yếu. Không dừng máy chủ và không in giá trị nào của biến môi trường.
const net = require('net');

const MIN_JWT_SECRET_LENGTH = 32;
const isOn = (value) => String(value || '').toLowerCase() === 'true';
const isLocalHost = (host) => ['127.0.0.1', 'localhost', '::1', ''].includes(String(host || '').trim().toLowerCase());
// Giữ đúng cách đọc biến có từ trước: chưa đặt hoặc 'false' là không kiểm.
const verifiesCertificate = (env) => String(env.DB_SSL_REJECT_UNAUTHORIZED || 'false').toLowerCase() !== 'false';

function buildDbSsl(env = process.env) {
    if (!isOn(env.DB_SSL)) return undefined;
    const rejectUnauthorized = verifiesCertificate(env);
    // mysql2 chỉ đối chiếu tên máy chủ với chứng thư khi có verifyIdentity; nối bằng địa chỉ IP thì không có tên để đối chiếu.
    if (rejectUnauthorized && !net.isIP(String(env.DB_HOST || ''))) return { rejectUnauthorized, verifyIdentity: true };
    return { rejectUnauthorized };
}

function collectSecurityWarnings(env = process.env) {
    const warnings = [];
    if (String(env.JWT_SECRET || '').trim().length < MIN_JWT_SECRET_LENGTH) {
        warnings.push(`JWT_SECRET ngắn hơn ${MIN_JWT_SECRET_LENGTH} ký tự: nên thay bằng chuỗi ngẫu nhiên dài (mọi người phải đăng nhập lại)`);
    }
    if (!isLocalHost(env.DB_HOST)) {
        if (!isOn(env.DB_SSL)) warnings.push('DB ở máy chủ từ xa nhưng chưa bật DB_SSL=true');
        else if (!verifiesCertificate(env)) warnings.push('chưa kiểm chứng thư của DB: đặt DB_SSL_REJECT_UNAUTHORIZED=true');
    }
    return warnings;
}

function warnInsecureConfig(env = process.env, log = console.warn) {
    const warnings = collectSecurityWarnings(env);
    if (warnings.length) log(['⚠️  Cấu hình bảo mật nên sửa:', ...warnings.map((item) => `   - ${item}`)].join('\n'));
    return warnings;
}

module.exports = { buildDbSsl, collectSecurityWarnings, warnInsecureConfig };
