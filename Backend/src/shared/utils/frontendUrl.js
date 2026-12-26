// Địa chỉ gốc của giao diện, dùng khi chèn đường dẫn vào thư gửi người dùng (thư mở ngoài ứng dụng nên cần địa chỉ đầy đủ).
// Thứ tự: FRONTEND_URL, INVITE_FRONTEND_URL, PUBLIC_APP_URL; không đặt biến nào thì dùng địa chỉ mặc định của thư mời.
const DEFAULT_FRONTEND_URL = 'https://cap-2-seven.vercel.app';

function frontendBaseUrl(env = process.env) {
    const configured = [env.FRONTEND_URL, env.INVITE_FRONTEND_URL, env.PUBLIC_APP_URL]
        .map((value) => String(value || '').trim())
        .find(Boolean);
    return (configured || DEFAULT_FRONTEND_URL).replace(/\/+$/, '');
}

module.exports = { DEFAULT_FRONTEND_URL, frontendBaseUrl };
