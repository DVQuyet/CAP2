// Quên mật khẩu: gửi mã 6 số qua email và đặt lại mật khẩu bằng mã đó.
const db = require('../../config/db');
const bcrypt = require('bcryptjs');
const { isSmtpConfigured: isEmailConfigured } = require('../../shared/utils/email');
const { invalidateAccountCache } = require('../../middleware/authMiddleware');
const { clearLoginFailures } = require('../../middleware/authRateLimit');
const { updatePasswordHash } = require('../../shared/utils/passwordChange');
const { rejectWeakPassword } = require('../../shared/validation/passwordPolicy');
const { disconnectAccountSockets } = require('../../shared/utils/realtime');
const { normalizeEmail } = require('../invitations/invitation.service');
const { RESET_MAX_FAILED_ATTEMPTS, clearResetToken, ensurePasswordResetTokensTable, issueResetCode } = require('./passwordReset.service');

const GENERIC_FORGOT_MSG = 'Nếu email đã đăng ký, bạn sẽ nhận mã xác nhận trong vài phút.';

exports.requestPasswordReset = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ success: false, message: 'Email không hợp lệ.' });
    }
    if (!isEmailConfigured()) {
        return res.status(503).json({ success: false, message: 'Chức năng quên mật khẩu cần cấu hình RESEND_API_KEY hoặc SMTP trong file .env.' });
    }

    try {
        await ensurePasswordResetTokensTable();
        const [rows] = await db.query('SELECT id, email FROM accounts WHERE LOWER(TRIM(email)) = ? LIMIT 1', [email]);
        // Trả lời ngay và giống hệt nhau dù email có tài khoản hay không; tạo mã và gửi thư chạy sau khi đã trả lời,
        // để cả nội dung lẫn thời gian phản hồi (kể cả khi gửi thư lỗi) không cho biết email nào đã đăng ký.
        res.json({ success: true, message: GENERIC_FORGOT_MSG });
        if (!rows.length) return undefined;
        // Gửi tới địa chỉ trong DB, không gửi tới chuỗi vừa gõ: DB so email không phân biệt dấu nên hai địa chỉ có thể khác người.
        return issueResetCode(rows[0].id, String(rows[0].email).trim()).catch((error) => console.error('❌ requestPasswordReset:', error));
    } catch (error) {
        console.error('❌ requestPasswordReset:', error);
        return res.status(500).json({ success: false, message: 'Không thể gửi mã. Thử lại sau.' });
    }
};

exports.resetPasswordWithCode = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const code = String(req.body?.code ?? '').trim();
    // Không trim mật khẩu: đăng ký và đăng nhập so sánh nguyên văn.
    const newPassword = String(req.body?.new_password ?? '');

    if (!email || !code || !newPassword.trim()) return res.status(400).json({ success: false, message: 'Vui lòng nhập đủ thông tin.' });
    if (rejectWeakPassword(res, newPassword, { email })) return;
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ success: false, message: 'Mã gồm 6 chữ số.' });

    try {
        await ensurePasswordResetTokensTable();
        const [tokRows] = await db.query(
            `SELECT prt.account_id, prt.code_hash, prt.expires_at, prt.failed_attempts, a.email AS account_email
             FROM password_reset_tokens prt
             JOIN accounts a ON prt.account_id = a.id
             WHERE LOWER(TRIM(a.email)) = ? LIMIT 1`,
            [email]
        );
        const token = tokRows[0];
        if (!token) return res.status(400).json({ success: false, message: 'Mã không hợp lệ hoặc đã hết hạn.' });

        if (new Date(token.expires_at) < new Date()) {
            await clearResetToken(token.account_id);
            return res.status(400).json({ success: false, message: 'Mã đã hết hạn. Yêu cầu gửi mã mới.' });
        }

        // Mã 6 số dễ dò: trừ lượt trước khi so, bằng một lệnh có điều kiện, để nhiều yêu cầu gửi cùng lúc không vượt số lần thử.
        const [taken] = await db.query('UPDATE password_reset_tokens SET failed_attempts = failed_attempts + 1 WHERE account_id = ? AND code_hash = ? AND failed_attempts < ?', [token.account_id, token.code_hash, RESET_MAX_FAILED_ATTEMPTS]);
        const ok = taken.affectedRows > 0 && await bcrypt.compare(code, token.code_hash);
        if (!ok) {
            const attempts = Number(token.failed_attempts || 0) + 1;
            if (!taken.affectedRows || attempts >= RESET_MAX_FAILED_ATTEMPTS) {
                return res.status(400).json({ success: false, message: 'Nhập sai quá nhiều lần. Vui lòng yêu cầu mã mới.' });
            }
            return res.status(400).json({
                success: false,
                message: `Mã xác nhận không đúng. Bạn còn ${RESET_MAX_FAILED_ATTEMPTS - attempts} lần thử.`,
            });
        }

        if (rejectWeakPassword(res, newPassword, { email: token.account_email })) return; // email của tài khoản gắn mã
        const hashed = await bcrypt.hash(newPassword, 10);
        await updatePasswordHash(db, token.account_id, hashed);
        invalidateAccountCache(token.account_id);
        clearLoginFailures(token.account_email); // chủ tài khoản vừa chứng minh qua email: bỏ khóa đăng nhập do gõ sai trước đó
        disconnectAccountSockets(req, token.account_id);
        await clearResetToken(token.account_id);

        return res.json({ success: true, message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập.' });
    } catch (error) {
        console.error('❌ resetPasswordWithCode:', error);
        return res.status(500).json({ success: false, message: 'Lỗi hệ thống. Thử lại sau.' });
    }
};
