const { db } = require('./common.service');

function listMembers(clanId) {
    let sql = `
            SELECT
                   a.id AS account_id,
                   COALESCE(a.email, p.email) AS email,
                   a.role_id,
                   COALESCE(a.status, 'no_account') AS status,
                   p.id AS person_id, p.display_name, p.first_name, p.middle_name, p.surname,
                   p.birth_date, p.death_date, p.is_living, p.clan_id, p.gender,
                   p.generation, p.branch, p.hometown, p.address, p.phone, p.email AS people_email,
                   p.avatar_url, p.bio, p.note
            FROM people p
            LEFT JOIN accounts a ON a.person_id = p.id AND a.role_id IN (2,3)
            LEFT JOIN archived_members am ON
                 (a.id IS NOT NULL AND am.account_id = a.id)
                 OR (CAST(JSON_UNQUOTE(JSON_EXTRACT(am.person_json, '$.id')) AS UNSIGNED) = p.id)
            WHERE am.id IS NULL
              AND NOT EXISTS (SELECT 1 FROM accounts pending WHERE pending.person_id = p.id AND pending.status = 'pending')
        `;
    const params = [];
    if (clanId !== null) {
        sql += ' AND p.clan_id = ?';
        params.push(clanId);
    }

    sql += ' ORDER BY p.generation, p.surname, p.middle_name, p.first_name, p.id';
    return db.query(sql, params);
}

// expires_at do Node ghi theo giờ của tiến trình, nên so với giờ của Node: so NOW() thì lệch khi DB khác múi giờ.
function listActiveTreeEditKeys(clanId) {
    return db.query(
        `
            SELECT
                k.id,
                k.member_account_id,
                k.member_person_id,
                k.clan_id,
                k.raw_key,
                k.expires_at,
                k.created_at,
                k.created_by_account_id,
                p.display_name,
                p.first_name,
                p.middle_name,
                p.surname
            FROM member_tree_edit_keys k
            INNER JOIN people p ON p.id = k.member_person_id
            WHERE k.clan_id = ?
              AND k.expires_at > ?
            ORDER BY k.created_at DESC, k.id DESC
            `, [clanId, new Date()]
    );
}

function findClan(conn, clanId) {
    return conn.query('SELECT id FROM clans WHERE id = ? LIMIT 1 FOR UPDATE', [clanId]);
}

function findByEmail(conn, emailTrim) {
    return conn.query('SELECT id FROM accounts WHERE email = ? LIMIT 1', [emailTrim]);
}

function insertPerson(conn, { clanId, displayName, fn, mid, sn, gVal, bd, ht, gen, emailTrim }) {
    return conn.query(
        `INSERT INTO people (clan_id, display_name, first_name, middle_name, surname, gender, birth_date, hometown, generation, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [clanId, displayName, fn, mid, sn, gVal, bd, ht, gen, emailTrim || null]
    );
}

function insertAccount(conn, emailTrim, hashedPassword, personId) {
    return conn.query(
        `INSERT INTO accounts (email, password, person_id, role_id, status) VALUES (?, ?, ?, 3, 'active')`,
        [emailTrim, hashedPassword, personId]
    );
}

function findDuplicateEmail(conn, email, accountId) {
    return conn.query('SELECT id FROM accounts WHERE email = ? AND id <> ?', [email, accountId]);
}

function updatePerson(conn, id, person) {
    const { display_name, gender, generation, birth_date, death_date, is_living } = person;
    return conn.query(
        `UPDATE people SET clan_id = ?, display_name = ?, first_name = ?, middle_name = ?, surname = ?,
         gender = ?, birth_date = ?, death_date = ?, is_living = ?, generation = ?, branch = ?,
         hometown = ?, address = ?, phone = ?, email = ?, zalo = ?, facebook = ?, avatar_url = ?, bio = ?, note = ?
         WHERE id = ?`,
        [person.clan_id, display_name, person.first_name, person.middle_name, person.surname, gender,
            birth_date, death_date, is_living, generation, person.branch, person.hometown, person.address,
            person.phone, person.people_email, person.zalo, person.facebook, person.avatar_url || null, person.bio, person.note, id]
    );
}

async function updateAccount(conn, targetAccountId, fields) {
    const assignments = Object.keys(fields).map(key => `${key} = ?`);
    if (assignments.length) {
        await conn.query(`UPDATE accounts SET ${assignments.join(', ')} WHERE id = ?`, [...Object.values(fields), targetAccountId]);
    }
}

module.exports = {
    listMembers,
    listActiveTreeEditKeys,
    findClan,
    findByEmail,
    insertPerson,
    insertAccount,
    findDuplicateEmail,
    updatePerson,
    updateAccount,
};
