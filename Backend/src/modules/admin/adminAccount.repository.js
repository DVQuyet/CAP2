const db = require("../../config/db");
const { ensureArchivedMembersTable } = require("../manager/archive.service");
const { ADMIN, isRoleId } = require("../../config/permissions");

const archivePersonOrAccountForAdmin = async ({ personId = null, accountId = null, archivedByAccountId, reason, connection = db }) => {
  await ensureArchivedMembersTable();

  let person = null;
  let account = null;

  if (personId) {
    const [personRows] = await connection.query("SELECT * FROM people WHERE id = ? LIMIT 1", [personId]);
    person = personRows[0] || null;
  }

  if (accountId) {
    const [accountRows] = await connection.query("SELECT id, email, role_id, person_id FROM accounts WHERE id = ? LIMIT 1", [accountId]);
    account = accountRows[0] || null;
    if (!person && account?.person_id) {
      const [personRows] = await connection.query("SELECT * FROM people WHERE id = ? LIMIT 1", [account.person_id]);
      person = personRows[0] || null;
    }
  } else if (person?.id) {
    const [accountRows] = await connection.query("SELECT id, email, role_id, person_id FROM accounts WHERE person_id = ? LIMIT 1", [person.id]);
    account = accountRows[0] || null;
  }

  if (!person && !account) {
    return { ok: false, status: 404, message: "Không tìm thấy dữ liệu cần lưu trữ" };
  }

  // Lưu trữ là khóa đăng nhập: không để admin tự khóa mình hoặc khóa admin khác.
  if (account && isRoleId(account.role_id, ADMIN)) {
    return { ok: false, status: 400, message: "Không xóa tài khoản Admin qua màn hình này" };
  }

  const archiveAccountId = account?.id ? Number(account.id) : -Number(person.id);
  const clanId = person?.clan_id || null;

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
        archived_at = CURRENT_TIMESTAMP`,
    [
      archiveAccountId,
      archivedByAccountId,
      clanId,
      reason,
      // Chỉ giữ email: mật khẩu băm và mã xác thực không được rời bảng accounts.
      JSON.stringify(account ? { email: account.email } : {}),
      person ? JSON.stringify(person) : null,
    ]
  );

  return { ok: true, account_id: archiveAccountId, person_id: person?.id || null, clan_id: clanId };
};

async function listAccounts() {
  await ensureArchivedMembersTable();
  const [rows] = await db.query(`
    SELECT
      a.id AS account_id,
      a.email,
      a.role_id,
      a.status,
      a.person_id,
      a.created_at,
      a.updated_at,
      p.first_name,
      p.middle_name,
      p.surname,
      p.display_name,
      CASE WHEN a.role_id = 1 THEN NULL ELSE COALESCE(p.clan_id, ac_primary.clan_id) END AS clan_id,
      CASE WHEN a.role_id = 1 THEN NULL ELSE COALESCE(c_person.clan_name, ac_names.clan_names) END AS clan_name,
      CASE WHEN a.role_id = 1 THEN NULL ELSE ac_names.clan_ids END AS managed_clan_ids,
      CASE WHEN a.role_id = 1 THEN NULL ELSE ac_names.clan_names END AS managed_clan_names
    FROM accounts a
    LEFT JOIN people p ON a.person_id = p.id
    LEFT JOIN clans c_person ON p.clan_id = c_person.id
    LEFT JOIN (
      SELECT account_id, MIN(clan_id) AS clan_id
      FROM account_clans
      WHERE status = 'active'
      GROUP BY account_id
    ) ac_primary ON ac_primary.account_id = a.id
    LEFT JOIN archived_members am ON am.account_id = a.id
    LEFT JOIN (
      SELECT ac.account_id,
             GROUP_CONCAT(DISTINCT ac.clan_id ORDER BY ac.clan_id SEPARATOR ',') AS clan_ids,
             GROUP_CONCAT(DISTINCT c.clan_name ORDER BY c.clan_name SEPARATOR ', ') AS clan_names
      FROM account_clans ac
      JOIN clans c ON c.id = ac.clan_id
      WHERE ac.status = 'active'
      GROUP BY ac.account_id
    ) ac_names ON ac_names.account_id = a.id
    WHERE am.id IS NULL
    ORDER BY
      CASE WHEN a.role_id = 1 THEN 0 ELSE 1 END,
      COALESCE(c_person.clan_name, ac_names.clan_names, 'zzz'),
      a.role_id ASC,
      a.id DESC
  `);
  return rows;
}

async function clanExists(clanId, connection = db) {
  const [clans] = await connection.query("SELECT id FROM clans WHERE id = ? LIMIT 1", [clanId]);
  return clans.length > 0;
}

async function insertPerson(connection, personPayload) {
  const [result] = await connection.query(
    `INSERT INTO people (clan_id, display_name, first_name, middle_name, surname, generation) VALUES (?, ?, ?, ?, ?, 1)`,
    personPayload
  );
  return result.insertId;
}

async function getProfile(connection, personId) {
  const [rows] = await connection.query(
    "SELECT clan_id, display_name, first_name, middle_name, surname FROM people WHERE id = ? LIMIT 1", [personId]
  );
  return rows[0] || null;
}

async function saveProfile(connection, account, personPayload) {
  if (account.person_id) {
    await connection.query(
      `UPDATE people SET clan_id = ?, display_name = ?, first_name = ?, middle_name = ?, surname = ? WHERE id = ?`,
      [...personPayload, account.person_id]
    );
    return account.person_id;
  }
  const personId = await insertPerson(connection, personPayload);
  await connection.query("UPDATE accounts SET person_id = ? WHERE id = ?", [personId, account.id]);
  return personId;
}

async function insertManager(person, email, hashedPassword, connection = db) {
  const clanId = person[0];
  let personId;
  if (person.length === 5) {
    personId = await insertPerson(connection, person);
  } else {
    const [result] = await connection.query(
      'INSERT INTO people (clan_id, display_name, first_name, middle_name, surname, gender, birth_date, hometown, generation) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      person
    );
    personId = result.insertId;
  }
  const [accountResult] = await connection.query(
    `INSERT INTO accounts (email, password, person_id, role_id, status) VALUES (?, ?, ?, 2, 'active')`,
    [email, hashedPassword, personId]
  );
  const accountId = accountResult.insertId;

  await connection.query(
    `INSERT INTO account_clans (account_id, clan_id, person_id, status)
     VALUES (?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE person_id = VALUES(person_id), status = 'active'`,
    [accountId, clanId, personId]
  );
  return { account_id: accountId, person_id: personId };
}

async function insertAccount(connection, email, hashedPassword, personId, roleId, status) {
  const [accResult] = await connection.query(
    `INSERT INTO accounts (email, password, person_id, role_id, status) VALUES (?, ?, ?, ?, ?)`,
    [email, hashedPassword, personId, roleId, status]
  );
  return accResult.insertId;
}

async function assignClan(connection, targetId, clanId, finalPersonId) {
  await connection.query(
    `INSERT INTO account_clans (account_id, clan_id, person_id, status)
     VALUES (?, ?, ?, 'active')
     ON DUPLICATE KEY UPDATE clan_id = VALUES(clan_id), person_id = VALUES(person_id), status = 'active'`,
    [targetId, clanId, finalPersonId]
  );
}

function clearClans(connection, targetId) {
  return connection.query("DELETE FROM account_clans WHERE account_id = ?", [targetId]);
}

async function getAccount(connection, targetId) {
  const [rows] = await connection.query("SELECT id, person_id, role_id, email, status FROM accounts WHERE id = ? LIMIT 1", [targetId]);
  return rows[0];
}

function setEmail(connection, targetId, email) {
  return connection.query("UPDATE accounts SET email = ? WHERE id = ?", [email, targetId]);
}

function setRole(connection, targetId, rid) {
  return connection.query("UPDATE accounts SET role_id = ? WHERE id = ?", [rid, targetId]);
}

function setStatus(connection, targetId, st) {
  return connection.query("UPDATE accounts SET status = ? WHERE id = ?", [st, targetId]);
}

module.exports = {
  archivePersonOrAccountForAdmin, listAccounts, clanExists, insertPerson, getProfile, saveProfile, insertManager,
  insertAccount, assignClan, clearClans, getAccount, setEmail, setRole, setStatus,
};
