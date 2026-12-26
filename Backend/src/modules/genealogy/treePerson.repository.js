const db = require('../../config/db');

const editableFields = [
    'clan_id', 'display_name', 'first_name', 'middle_name', 'surname', 'gender',
    'birth_date', 'death_date', 'is_living', 'generation', 'branch', 'hometown', 'address',
    'phone', 'email', 'zalo', 'facebook', 'avatar_url', 'avatar_media_id', 'bio', 'note',
    'tree_x', 'tree_y', 'display_order', 'birth_date_precision', 'birth_calendar',
    'death_date_precision', 'death_calendar', 'death_anniversary_lunar', 'source_type', 'source_note',
];

async function clanOf(connection, id) {
    const [[person]] = await connection.query('SELECT clan_id FROM people WHERE id = ? LIMIT 1', [id]);
    return person;
}

// Khóa dòng để người khác không ghi xen giữa lúc đọc và lúc ghi.
async function forEdit(connection, id) {
    const [[person]] = await connection.query(
        `SELECT ${editableFields.join(', ')} FROM people WHERE id = ? LIMIT 1 FOR UPDATE`, [id]
    );
    return person;
}

async function insert(connection, person) {
    const fields = editableFields.filter(key => Object.hasOwn(person, key));
    const [result] = await connection.query(
        `INSERT INTO people (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map(key => person[key])
    );
    return result.insertId;
}

async function update(connection, id, person) {
    await connection.query(
        `UPDATE people SET ${editableFields.map(key => key + ' = ?').join(', ')} WHERE id = ?`,
        [...editableFields.map(key => person[key]), id]
    );
}

// Phản hồi gồm cả các cột hồ sơ không được phép sửa.
async function updatedPerson(personId) {
    const [updatedRows] = await db.query(
        `
        SELECT p.*, a.id AS account_id, a.email AS account_email, a.role_id, a.status AS account_status
        FROM people p
        LEFT JOIN accounts a ON a.person_id = p.id
        WHERE p.id = ?
        LIMIT 1
        `,
        [personId]
    );
    return updatedRows[0] || null;
}

async function accountForPerson(personId, connection) {
    const [[account]] = await connection.query(
        'SELECT id, role_id, email FROM accounts WHERE person_id = ? ORDER BY id ASC LIMIT 1 FOR UPDATE', [personId]
    );
    return account;
}

async function hasRelations(personId, connection = db) {
    const [rows] = await connection.query(
        `(SELECT 1 AS related FROM families WHERE father_id = ? OR mother_id = ? LIMIT 1)
         UNION ALL (SELECT 1 FROM children WHERE person_id = ? LIMIT 1)`,
        [personId, personId, personId]
    );
    return rows.length > 0;
}

// Người chuyển dòng họ thì liên kết tài khoản - dòng họ đi theo: liên kết cũ còn lại sẽ cho xem ảnh, nhận thông báo của họ cũ.
// Mỗi người chỉ có một dòng (uk_person_once); liên kết của cùng tài khoản qua hồ sơ khác ở hai họ này thì bỏ (uk_account_clan).
async function moveAccountClan(connection, personId, fromClanId, toClanId) {
    if (Number(fromClanId ?? 0) === Number(toClanId ?? 0)) return;
    if (toClanId == null) {
        await connection.query('DELETE FROM account_clans WHERE person_id = ?', [personId]);
        return;
    }
    await connection.query(
        `DELETE FROM account_clans WHERE account_id IN (SELECT id FROM accounts WHERE person_id = ?)
         AND clan_id IN (?, ?) AND person_id <> ?`,
        [personId, fromClanId ?? toClanId, toClanId, personId]
    );
    // created_at là lúc vào dòng họ hiện tại: thông báo có từ trước đó thuộc họ cũ (memberNotification.scope.js).
    const [moved] = await connection.query(
        'UPDATE account_clans SET clan_id = ?, created_at = CURRENT_TIMESTAMP WHERE person_id = ?', [toClanId, personId]
    );
    // Tài khoản do quản trị tạo có thể chưa có dòng liên kết.
    if (!moved.affectedRows) {
        await connection.query(
            "INSERT INTO account_clans (account_id, clan_id, person_id, status) SELECT id, ?, person_id, 'active' FROM accounts WHERE person_id = ?",
            [toClanId, personId]
        );
    }
}

async function hasActiveAccount(personId, connection = db) {
    const [rows] = await connection.query(
        "SELECT id FROM accounts WHERE person_id = ? AND status = 'active' LIMIT 1", [personId]
    );
    return rows.length > 0;
}

async function emailTaken(email, connection = db) {
    const [rows] = await connection.query('SELECT id FROM accounts WHERE email = ? LIMIT 1', [email]);
    return rows.length > 0;
}

async function insertAccount(connection, personId, clanId, account, hash, upsertMembership) {
    const [result] = await connection.query(
        `INSERT INTO accounts (email, password, person_id, role_id, status) VALUES (?, ?, ?, ?, 'active')`,
        [account.email, hash, personId, account.roleId]
    );
    const onDuplicate = upsertMembership
        ? " ON DUPLICATE KEY UPDATE person_id = VALUES(person_id), status = 'active'" : '';
    await connection.query(
        `INSERT INTO account_clans (account_id, clan_id, person_id, status) VALUES (?, ?, ?, 'active')${onDuplicate}`,
        [result.insertId, clanId, personId]
    );
    return result.insertId;
}

function updateRole(connection, accountId, roleId) {
    return connection.query('UPDATE accounts SET role_id = ? WHERE id = ?', [roleId, accountId]);
}

function updateEmail(connection, personId, email) {
    return connection.query('UPDATE people SET email = ? WHERE id = ?', [email, personId]);
}

// Giữ nguyên toàn bộ hồ sơ người để có thể phục hồi từ kho lưu trữ.
async function archivePerson(connection, personId) {
    const [personRows] = await connection.query(
        'SELECT * FROM people WHERE id = ? LIMIT 1 FOR UPDATE',
        [personId]
    );
    return personRows[0];
}

async function saveArchive(connection, person, personId, account, archivedBy) {
    const clanId = person.clan_id || null;
    const targetAccountId = account ? account.id : -personId;
    // Chỉ giữ email: mật khẩu băm và mã xác thực không được rời bảng accounts (phục hồi không cần tới).
    const accountJson = JSON.stringify(account ? { email: account.email } : {});
    const reason = 'Tự động lưu trữ khi xóa khỏi sơ đồ cây gia phả';

    await connection.query(
        `INSERT INTO archived_members
         (account_id, archived_by_account_id, clan_id, archived_reason, account_json, person_json)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            archived_by_account_id = VALUES(archived_by_account_id),
            clan_id = VALUES(clan_id),
            archived_reason = VALUES(archived_reason),
            account_json = VALUES(account_json),
            person_json = VALUES(person_json),
            archived_at = CURRENT_TIMESTAMP`, [
            targetAccountId,
            archivedBy,
            clanId,
            reason,
            accountJson,
            JSON.stringify(person),
        ]
    );
}

module.exports = {
    clanOf, forEdit, insert, update, updatedPerson, accountForPerson, moveAccountClan, hasRelations, hasActiveAccount, emailTaken,
    insertAccount, updateRole, updateEmail, archivePerson, saveArchive,
};
