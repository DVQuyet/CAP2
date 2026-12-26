const db = require("../../config/db");
const bcrypt = require("bcryptjs");
const { rejectWeakPassword } = require("../../shared/validation/passwordPolicy");
const { normalizeEmail } = require("../invitations/invitation.service");
const { isDbInputError, sendDbInputError } = require("../../shared/utils/dbInputError");
const { ensureFreeSubscriptionForClan } = require("../billing/billing.service");
const { treeChanged } = require("../../shared/treeUpdate.controller");

function managerPersonValues(clanId, person) {
    return [
        clanId,
        String(person.display_name).trim(),
        person.first_name ? String(person.first_name).trim() : "",
        person.middle_name ? String(person.middle_name).trim() : "",
        person.surname ? String(person.surname).trim() : "",
        Number(person.gender) || 1,
        person.birth_date || null,
        person.hometown ? String(person.hometown).trim() : "",
    ];
}

// Đăng ký dòng họ + tài khoản Manager
exports.registerClanWithManager = async(req, res) => {
    const {
        clan_name,
        email,
        password,
        display_name,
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

        const [{ insertId: clanId }] = await connection.query("INSERT INTO clans (clan_name) VALUES (?)", [
            String(clan_name).trim(),
        ]);
        await ensureFreeSubscriptionForClan(clanId, connection);

        const hashedPassword = await bcrypt.hash(password, 10);

        const [{ insertId: personId }] = await connection.query(
            `INSERT INTO people (clan_id, display_name, first_name, middle_name, surname, gender, birth_date, hometown, generation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            managerPersonValues(clanId, req.body)
        );

        const [accountResult] = await connection.query(
            "INSERT INTO accounts (email, password, person_id, role_id, status) VALUES (?, ?, ?, 2, 'active')", [emailTrim, hashedPassword, personId]
        );

        // Thiếu liên kết này thì các trang xác định dòng họ qua account_clans không nhận ra quản lý vừa đăng ký.
        await connection.query(
            "INSERT INTO account_clans (account_id, clan_id, person_id, status) VALUES (?, ?, ?, 'active')", [accountResult.insertId, clanId, personId]
        );

        await connection.commit();
        if (personId) await treeChanged(req, 'person_created', () => clanId);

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
