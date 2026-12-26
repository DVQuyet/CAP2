// Gọi SAU khi đã ghi DB: khóa, xóa hoặc đổi vai trò một tài khoản phải có hiệu lực ngay với phiên đang mở.
// Trạng thái tài khoản được nhớ đệm vài chục giây, còn socket chỉ kiểm token lúc kết nối, nên phải bỏ cả hai.
const { invalidateAccountCache } = require('../../middleware/authMiddleware');
const { disconnectAccountSockets } = require('./realtime');

function refreshAccountSession(req, accountId) {
    const id = Number(accountId);
    if (!Number.isInteger(id) || id <= 0) return; // người chưa có tài khoản
    invalidateAccountCache(id);
    disconnectAccountSockets(req, id);
}

module.exports = { refreshAccountSession };
