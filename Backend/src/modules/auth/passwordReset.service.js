// Mã đặt lại mật khẩu: tạo, lưu mã băm, gửi thư.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../../config/db');
const { sendMail } = require('../../shared/utils/email');

const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const RESET_RESEND_COOLDOWN_MS = 60 * 1000;
const RESET_MAX_FAILED_ATTEMPTS = 5;

// Mã đặt lại lưu trong DB (không lưu bộ nhớ tạm, vì server khởi động lại sẽ làm mất mã).
let resetTokensTableReady = null;
function ensurePasswordResetTokensTable() {
    if (!resetTokensTableReady) {
        resetTokensTableReady = (async () => {
            await db.query(`
                CREATE TABLE IF NOT EXISTS password_reset_tokens (
                    id INT NOT NULL AUTO_INCREMENT,
                    account_id INT NOT NULL,
                    code_hash VARCHAR(255) NOT NULL,
                    expires_at DATETIME NOT NULL,
                    failed_attempts INT NOT NULL DEFAULT 0,
                    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (id),
                    UNIQUE KEY uk_password_reset_account (account_id),
                    CONSTRAINT fk_password_reset_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            `);
            const [columns] = await db.query(
                `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'password_reset_tokens' AND COLUMN_NAME = 'failed_attempts'`
            );
            if (!columns.length) {
                await db.query('ALTER TABLE password_reset_tokens ADD COLUMN failed_attempts INT NOT NULL DEFAULT 0');
            }
        })().catch((error) => {
            resetTokensTableReady = null;
            throw error;
        });
    }
    return resetTokensTableReady;
}

async function clearResetToken(accountId) {
    await db.query('DELETE FROM password_reset_tokens WHERE account_id = ?', [accountId]);
}

function generateOtp() {
    return String(crypto.randomInt(100000, 1000000));
}

async function sendResetEmail(to, code) {
    const subject = 'Mã đặt lại mật khẩu — Gia Phả Việt';
    const text = `Mã xác nhận đặt lại mật khẩu của bạn: ${code}\nMã có hiệu lực trong 15 phút. Nếu bạn không yêu cầu, bỏ qua email này.`;
    const html = `
      <p>Xin chào,</p>
      <p>Mã xác nhận đặt lại mật khẩu của bạn: <strong style="font-size:18px;letter-spacing:2px;">${code}</strong></p>
      <p>Mã có hiệu lực trong <strong>15 phút</strong>.</p>
      <p>Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.</p>
    `;

    // Dùng chung bộ gửi mail: ưu tiên Resend (Render chặn cổng SMTP), dự phòng SMTP.
    await sendMail({ to, subject, text, html });
}

async function issueResetCode(accountId, email) {
    // Chống spam email: mỗi tài khoản chỉ nhận một mã mới mỗi phút (tuổi mã tính bằng đồng hồ của DB).
    const [existing] = await db.query(
        'SELECT TIMESTAMPDIFF(SECOND, created_at, CURRENT_TIMESTAMP) AS age_seconds FROM password_reset_tokens WHERE account_id = ? LIMIT 1',
        [accountId]
    );
    const ageSeconds = existing.length ? Number(existing[0].age_seconds) : null;
    if (ageSeconds !== null && ageSeconds * 1000 < RESET_RESEND_COOLDOWN_MS) return;

    const code = generateOtp();
    const codeHash = await bcrypt.hash(code, 10);
    await db.query(
        `INSERT INTO password_reset_tokens (account_id, code_hash, expires_at, failed_attempts) VALUES (?, ?, ?, 0)
         ON DUPLICATE KEY UPDATE code_hash = VALUES(code_hash), expires_at = VALUES(expires_at),
                                 failed_attempts = 0, created_at = CURRENT_TIMESTAMP`,
        [accountId, codeHash, new Date(Date.now() + RESET_CODE_TTL_MS)]
    );
    try {
        await sendResetEmail(email, code);
    } catch (mailErr) {
        console.error('❌ sendResetEmail:', mailErr);
        await clearResetToken(accountId); // thư không đi thì mã vô dụng: xóa để lần xin sau không bị chặn bởi thời gian chờ
    }
}

module.exports = { RESET_MAX_FAILED_ATTEMPTS, clearResetToken, ensurePasswordResetTokensTable, issueResetCode };
