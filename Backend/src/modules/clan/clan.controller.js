const db = require("../../config/db");
const bcrypt = require("bcryptjs");
const { rejectWeakPassword } = require("../../shared/validation/passwordPolicy");
const { normalizeEmail } = require("../invitations/invitation.service");
const { isDbInputError, sendDbInputError } = require("../../shared/utils/dbInputError");
const { ensureFreeSubscriptionForClan } = require("../billing/billing.service");

// Đăng ký dòng họ + tài khoản Manager
exports.registerClanWithManager = async(req, res) => {
    const {
        clan_name,
        email,
        password,
        display_name,
        first_name,
        middle_name,
        surname,
        birth_date,
        gender,
        hometown,
    } = req.body;

    if (!clan_name || String(clan_name).trim() === "") {
        return res.status(400).json({ success: false, message: "Thiếu tên dòng họ" });
    }

    if (!email || String(email).trim() === "") {
        return res.status(400).json({ success: false, message: "Thiếu email" });
    }

    if (!password || String(password).trim() === "") return res.status(400).json({ success: false, message: "Thiếu mật khẩu" });
    if (rejectWeakPassword(res, String(password), { email })) return;

    if (!display_name || String(display_name).trim() === "") {
        return res.status(400).json({ success: false, message: "Thiếu tên hiển thị" });
    }

    const emailTrim = normalizeEmail(email);
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [clanResult] = await connection.query("INSERT INTO clans (clan_name) VALUES (?)", [
            String(clan_name).trim(),
        ]);
        const clanId = clanResult.insertId;
        await ensureFreeSubscriptionForClan(clanId, connection);

        const hashedPassword = await bcrypt.hash(password, 10);

        const [personResult] = await connection.query(
            `INSERT INTO people (clan_id, display_name, first_name, middle_name, surname, gender, birth_date, hometown, generation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`, [
                clanId,
                String(display_name).trim(),
                first_name ? String(first_name).trim() : "",
                middle_name ? String(middle_name).trim() : "",
                surname ? String(surname).trim() : "",
                Number(gender) || 1,
                birth_date || null,
                hometown ? String(hometown).trim() : "",
            ]
        );

        const personId = personResult.insertId;

        const [accountResult] = await connection.query(
            "INSERT INTO accounts (email, password, person_id, role_id, status) VALUES (?, ?, ?, 2, 'active')", [emailTrim, hashedPassword, personId]
        );

        // Thiếu liên kết này thì các trang xác định dòng họ qua account_clans không nhận ra quản lý vừa đăng ký.
        await connection.query(
            "INSERT INTO account_clans (account_id, clan_id, person_id, status) VALUES (?, ?, ?, 'active')", [accountResult.insertId, clanId, personId]
        );

        await connection.commit();

        return res.json({
            success: true,
            message: "Đăng ký dòng họ và tài khoản Manager thành công",
            clan_id: clanId,
            account_id: accountResult.insertId,
            person_id: personId,
        });
    } catch (error) {
        await connection.rollback();
        console.error("registerClanWithManager error:", error);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(400).json({ success: false, message: "Email đã tồn tại" });
        }
        if (isDbInputError(error)) return sendDbInputError(res);
        return res.status(500).json({ success: false, message: "Lỗi đăng ký dòng họ + manager" });
    } finally {
        connection.release();
    }
};
