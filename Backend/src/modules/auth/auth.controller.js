const crypto = require('crypto');
const db = require('../../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getJwtSecret, signMediaToken } = require('../../config/jwt');
const { getRoleName } = require('../../config/roles');
const { consumeOAuthCode } = require('./oauthCodeStore');
const { verifyMeToken } = require('../../middleware/authMiddleware');
const { rejectWeakPassword } = require('../../shared/validation/passwordPolicy');
const { ensureProfileCompletedColumn } = require('../../shared/utils/profileCompletion');
const {
    attachSocialProviderToAccount,
    getAuthenticatedUser,
    verifySocialRegistrationToken,
} = require('./socialAuth.service');

// Mã băm giả (cùng độ khó với mã băm thật) để lần đăng nhập với email không tồn tại cũng tốn đúng một lần bcrypt.
let dummyHash = null;
const dummyPasswordHash = () => (dummyHash ||= bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10));

let hasEnsuredArchivedMembersTable = false;
async function ensureArchivedMembersTable() {
    if (hasEnsuredArchivedMembersTable) return;
    await db.query(`
        CREATE TABLE IF NOT EXISTS archived_members (
            id INT PRIMARY KEY AUTO_INCREMENT,
            account_id INT NOT NULL,
            archived_by_account_id INT NOT NULL,
            clan_id INT NULL,
            archived_reason TEXT NULL,
            account_json JSON NOT NULL,
            person_json JSON NULL,
            archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_archived_account (account_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    hasEnsuredArchivedMembersTable = true;
}
exports.register = async (req, res) => {
    const { email, password, display_name, first_name, middle_name, surname, birth_date, gender, hometown, clan_id } = req.body;
    let emailTrim = String(email || '').trim().toLowerCase();
    const normalizedClanId = Number(clan_id);
    let socialRegistration = null;

    if (req.body?.social_registration_token) {
        try {
            socialRegistration = verifySocialRegistrationToken(req.body.social_registration_token);
            if (emailTrim && emailTrim !== socialRegistration.email) {
                return res.status(400).json({ success: false, message: "Email không khớp với tài khoản mạng xã hội đã xác thực" });
            }
            emailTrim = socialRegistration.email;
        } catch (error) {
            return res.status(400).json({ success: false, message: "Phiên đăng ký bằng mạng xã hội không hợp lệ hoặc đã hết hạn" });
        }
    }

    if (!Number.isInteger(normalizedClanId) || normalizedClanId <= 0) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập ID dòng họ hợp lệ" });
    }

    if (!emailTrim || !password) return res.status(400).json({ success: false, message: "Vui lòng nhập email và mật khẩu" });
    if (rejectWeakPassword(res, password, { email: emailTrim })) return;

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const [clanRows] = await connection.query('SELECT id FROM clans WHERE id = ? LIMIT 1', [normalizedClanId]);
        if (!clanRows.length) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "ID dòng họ không tồn tại" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const sqlPeople = `INSERT INTO people (clan_id, display_name, first_name, middle_name, surname, gender, birth_date, hometown, generation) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`;
        const [personResult] = await connection.query(sqlPeople, [normalizedClanId, display_name, first_name, middle_name, surname, gender, birth_date, hometown]);
        const personId = personResult.insertId;

        const sqlAccount = `INSERT INTO accounts (email, password, person_id, role_id) VALUES (?, ?, ?, 3)`;
        const [accountResult] = await connection.query(sqlAccount, [emailTrim, hashedPassword, personId]);

        if (socialRegistration) {
            await attachSocialProviderToAccount(connection, {
                accountId: accountResult.insertId,
                token: req.body.social_registration_token,
            });
        }

        await connection.commit();
        res.json({ success: true, message: "Đăng ký thành công!" });
    } catch (error) {
        try { await connection.rollback(); } catch (_) {}
        console.error("❌ Lỗi Đăng ký:", error);
        res.status(400).json({ success: false, message: error.code === 'ER_DUP_ENTRY' ? "Email đã tồn tại!" : "Lỗi dữ liệu hệ thống" });
    } finally {
        connection.release();
    }
};

// 🌟 ĐÃ SỬA LỖI 500 Ở HÀM LOGIN NÀY 🌟
exports.login = async (req, res) => {
    const { email, password } = req.body;
    
    // Kiểm tra rỗng để chống sập server
    if(!email || !password) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập email và mật khẩu!" });
    }

    const emailTrim = String(email).trim().toLowerCase();

    try {
        await ensureProfileCompletedColumn();
        await ensureArchivedMembersTable();
        const sql = `SELECT a.*, p.display_name FROM accounts a 
                     LEFT JOIN people p ON a.person_id = p.id 
                     WHERE LOWER(TRIM(a.email)) = ?`;
        const [results] = await db.query(sql, [emailTrim]);

        // Luôn so mật khẩu, kể cả khi email không có tài khoản (so với mã băm giả), và chỉ nói "bị khóa/chờ duyệt"
        // sau khi mật khẩu đúng: nội dung lẫn thời gian phản hồi đều không cho biết email nào đã đăng ký.
        const user = results[0] || null;
        const match = await bcrypt.compare(String(password), user ? String(user.password) : dummyPasswordHash()).catch(() => false);

        if (user && match) {
            const [archivedRows] = await db.query('SELECT id FROM archived_members WHERE account_id = ? LIMIT 1', [user.id]);
            if (archivedRows.length > 0) {
                return res.status(403).json({ success: false, message: 'Tài khoản của bạn đã bị khóa, vui lòng liên hệ với manager.' });
            }
            if (user.status === 'rejected') {
                return res.status(403).json({ success: false, message: 'Tài khoản của bạn đã bị từ chối đăng nhập. Vui lòng liên hệ quản trị viên.' });
            }
            if (user.status === 'pending') {
                return res.status(403).json({ success: false, message: 'Tài khoản của bạn đang chờ quản trị viên phê duyệt.' });
            }

            const secret = getJwtSecret();
            const role_name = getRoleName(user.role_id);
            
            const token = jwt.sign(
                {
                    id: user.id,
                    account_id: user.id,
                    person_id: user.person_id,
                    role_id: user.role_id,
                    role_name,
                    role: role_name,
                    email: user.email,
                    profile_completed: Number(user.profile_completed || 0)
                },
                secret, 
                { expiresIn: '24h' }
            );

            res.json({
                success: true,
                message: "Đăng nhập thành công!",
                token: token,
                user: {
                    id: user.id,
                    account_id: user.id,
                    person_id: user.person_id,
                    role_id: user.role_id,
                    role_name,
                    role: role_name,
                    status: user.status,
                    name: user.display_name,
                    email: user.email,
                    profile_completed: Number(user.profile_completed || 0)
                }
            });
        } else {
            res.status(401).json({ success: false, message: "Email hoặc mật khẩu không chính xác!" });
        }
    } catch (error) {
        console.error("❌ Lỗi Đăng nhập:", error);
        res.status(500).json({ success: false, message: "Lỗi kết nối server" });
    }
};

exports.getSocialRegistrationProfile = async (req, res) => {
    try {
        const social = verifySocialRegistrationToken(req.query?.token);
        const nameParts = String(social.fullName || '').trim().split(/\s+/).filter(Boolean);
        const firstName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : (nameParts[0] || '');
        const surname = nameParts.length > 1 ? nameParts[0] : '';
        const middleName = nameParts.length > 2 ? nameParts.slice(1, -1).join(' ') : '';

        return res.json({
            success: true,
            profile: {
                provider: social.provider,
                email: social.email,
                full_name: social.fullName,
                display_name: social.fullName,
                surname,
                middle_name: middleName,
                first_name: firstName,
                avatar_url: social.avatarUrl,
                invite: social.invite || null,
                clan_id: social.invite?.clan_id || null,
            },
        });
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: 'Phiên đăng ký bằng mạng xã hội không hợp lệ hoặc đã hết hạn.',
        });
    }
};

exports.me = (req, res) => verifyMeToken(req, res, async () => {
    try {
        const accountId = Number(req.user.id || req.user.account_id);
        if (!Number.isInteger(accountId) || accountId <= 0) {
            return res.status(401).json({ success: false, message: 'Token không hợp lệ.' });
        }

        const user = await getAuthenticatedUser(accountId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản.' });
        }

        return res.json({ success: true, user });
    } catch (error) {
        return res.status(403).json({
            success: false,
            message: 'Token không hợp lệ hoặc đã hết hạn.',
        });
    }
});

// Cấp token chỉ-xem-media để đặt lên URL ảnh/ghi âm thay cho JWT đăng nhập.
exports.getMediaToken = (req, res) => {
    const accountId = Number(req.user?.id || req.user?.account_id);
    if (!Number.isInteger(accountId) || accountId <= 0) {
        return res.status(401).json({ success: false, code: 'TOKEN_INVALID', message: 'Token không hợp lệ.' });
    }
    return res.json({ success: true, media_token: signMediaToken(accountId) });
};

// Đổi mã đăng nhập mạng xã hội (dùng một lần, sống 60 giây) lấy JWT.
exports.exchangeOAuthCode = (req, res) => {
    const token = consumeOAuthCode(req.body?.code);
    if (!token) {
        return res.status(400).json({ success: false, message: 'Mã đăng nhập không hợp lệ hoặc đã hết hạn.' });
    }
    return res.json({ success: true, token });
};

const passwordReset = require('./passwordReset.controller');
exports.requestPasswordReset = passwordReset.requestPasswordReset;
exports.resetPasswordWithCode = passwordReset.resetPasswordWithCode;

// Dùng bởi scripts/migrate.js để chạy trước các bước chỉnh schema.
module.exports.ensureArchivedMembersTable = ensureArchivedMembersTable;
