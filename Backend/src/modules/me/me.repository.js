const db = require("../../config/db");
const { NOT_ARCHIVED_SQL } = require("../genealogy/hiddenPeople.service");
const { linkAccountClan } = require("../../shared/utils/accountClans");

let hasEnsuredAccountPeopleTable = false;
// Luôn chạy trên kết nối riêng của pool: CREATE TABLE trong transaction làm MySQL tự commit và nhả khóa.
async function ensureAccountPeopleTable() {
  if (hasEnsuredAccountPeopleTable) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS account_people (
      id BIGINT NOT NULL AUTO_INCREMENT,
      account_id INT NOT NULL,
      person_id INT NOT NULL,
      clan_id INT NOT NULL,
      role ENUM('self','manager','viewer','editor') NOT NULL DEFAULT 'self',
      is_default TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_account_people_account_person (account_id, person_id),
      KEY idx_account_people_account_default (account_id, is_default),
      KEY idx_account_people_clan_person (clan_id, person_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  hasEnsuredAccountPeopleTable = true;
}

async function getAccountBaseContext(connection, accountId) {
  const [accountRows] = await connection.query(
    `
    SELECT
      a.id AS account_id,
      a.email,
      a.person_id AS account_person_id,
      a.role_id,
      a.status,
      a.profile_completed,
      ap.person_id AS mapped_person_id,
      ap.clan_id AS mapped_clan_id,
      own.clan_id AS own_clan_id,
      ac.person_id AS membership_person_id,
      ac.clan_id AS membership_clan_id
    FROM accounts a
    LEFT JOIN account_people ap
      ON ap.account_id = a.id AND ap.is_default = 1
    LEFT JOIN account_clans ac
      ON ac.account_id = a.id AND ac.status = 'active'
    LEFT JOIN people own
      ON own.id = COALESCE(a.person_id, ac.person_id)
    WHERE a.id = ?
    ORDER BY ap.id DESC, ac.id ASC
    LIMIT 1
    `,
    [accountId]
  ).catch(async (error) => {
    if (error?.code !== "ER_NO_SUCH_TABLE") throw error;
    const [fallbackRows] = await connection.query(
      `
      SELECT
        a.id AS account_id,
        a.email,
        a.person_id AS account_person_id,
        a.role_id,
        a.status,
        a.profile_completed,
        NULL AS mapped_person_id,
        NULL AS mapped_clan_id,
        own.clan_id AS own_clan_id,
        ac.person_id AS membership_person_id,
        ac.clan_id AS membership_clan_id
      FROM accounts a
      LEFT JOIN account_clans ac
        ON ac.account_id = a.id AND ac.status = 'active'
      LEFT JOIN people own
        ON own.id = COALESCE(a.person_id, ac.person_id)
      WHERE a.id = ?
      ORDER BY ac.id ASC
      LIMIT 1
      `,
      [accountId]
    );
    return [fallbackRows];
  });
  return accountRows[0] || null;
}

// Người của "góc nhìn" đã lưu; bị chuyển vào kho lưu trữ sau khi chọn thì coi như không còn.
async function findSavedViewPerson(connection, personId) {
  const [rows] = await connection.query(
    `
    SELECT p.id, p.clan_id, p.display_name, p.surname, p.middle_name, p.first_name, p.gender, p.generation, p.birth_date
    FROM people p
    WHERE p.id = ? AND ${NOT_ARCHIVED_SQL}
    LIMIT 1
    `,
    [personId]
  );
  return rows[0] || null;
}

async function findContextPerson(connection, preferredPersonId) {
  const [personRows] = await connection.query(
    `
    SELECT id, clan_id, display_name, surname, middle_name, first_name, gender, generation, birth_date
    FROM people
    WHERE id = ?
    LIMIT 1
    `,
    [preferredPersonId]
  );
  return personRows[0] || null;
}

async function findClan(connection, clanId) {
  const [clanRows] = await connection.query(
    "SELECT id, clan_name FROM clans WHERE id = ? LIMIT 1",
    [clanId]
  );
  return clanRows[0] || null;
}

async function listContextPeople(clanId, search, limit) {
  const params = [clanId];
  let whereSearch = "";
  if (search) {
    whereSearch = `
      AND (
        LOWER(p.display_name) LIKE ?
        OR LOWER(CONCAT_WS(' ', p.surname, p.middle_name, p.first_name)) LIKE ?
        OR LOWER(p.first_name) LIKE ?
      )
    `;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  params.push(limit);

  const [rows] = await db.query(
    `
    SELECT
      p.id,
      p.display_name,
      p.surname,
      p.middle_name,
      p.first_name,
      p.gender,
      p.generation,
      p.birth_date,
      p.death_date
    FROM people p
    WHERE p.clan_id = ? AND ${NOT_ARCHIVED_SQL}
      AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.person_id = p.id AND a.status = 'pending')
      ${whereSearch}
    ORDER BY p.generation ASC, p.display_order ASC, p.surname ASC, p.middle_name ASC, p.first_name ASC, p.id ASC
    LIMIT ?
    `,
    params
  );
  return rows;
}

async function findPersonForUpdate(connection, personId) {
  const [personRows] = await connection.query(
    `
    SELECT p.id, p.clan_id, p.display_name, p.surname, p.middle_name, p.first_name, p.is_living
    FROM people p
    WHERE p.id = ? AND ${NOT_ARCHIVED_SQL}
    LIMIT 1
    FOR UPDATE
    `,
    [personId]
  );
  return personRows[0];
}

async function hasOtherOwner(connection, personId, accountId) {
  const [ownerRows] = await connection.query(
    "SELECT id FROM accounts WHERE person_id = ? AND id <> ? LIMIT 1",
    [personId, accountId]
  );
  const [mappedRows] = await connection.query(
    "SELECT account_id FROM account_people WHERE person_id = ? AND account_id <> ? AND role = 'self' LIMIT 1",
    [personId, accountId]
  );
  return ownerRows.length || mappedRows.length;
}

async function setDefaultPerson(connection, accountId, personId, clanId) {
  await connection.query(
    "UPDATE account_people SET is_default = 0 WHERE account_id = ?",
    [accountId]
  );
  await connection.query(
    `
    INSERT INTO account_people (account_id, person_id, clan_id, role, is_default)
    VALUES (?, ?, ?, 'self', 1)
    ON DUPLICATE KEY UPDATE
      clan_id = VALUES(clan_id),
      role = VALUES(role),
      is_default = 1,
      updated_at = CURRENT_TIMESTAMP
    `,
    [accountId, personId, clanId]
  );
}

async function findAccountForUpdate(connection, accountId) {
  const [accountRows] = await connection.query(
    "SELECT id, email, person_id, role_id, status, profile_completed FROM accounts WHERE id = ? LIMIT 1 FOR UPDATE",
    [accountId]
  );
  return accountRows[0];
}

async function findMembershipClan(connection, accountId) {
  const [membershipRows] = await connection.query(
    `SELECT clan_id FROM account_clans
     WHERE account_id = ? AND status = 'active'
     ORDER BY id ASC
     LIMIT 1`,
    [accountId]
  ).catch((error) => {
    if (error?.code === "ER_NO_SUCH_TABLE") return [[]];
    throw error;
  });
  return membershipRows?.[0]?.clan_id;
}

async function findInviteClan(connection, accountId) {
  const [inviteRows] = await connection.query(
    `SELECT clan_id FROM invitations
     WHERE LOWER(TRIM(email)) = (SELECT LOWER(TRIM(email)) FROM accounts WHERE id = ? LIMIT 1)
       AND status = 'accepted'
       AND clan_id IS NOT NULL
     ORDER BY accepted_at DESC, id DESC
     LIMIT 1`,
    [accountId]
  ).catch((error) => {
    if (error?.code === "ER_NO_SUCH_TABLE") return [[]];
    throw error;
  });

  return inviteRows?.[0]?.clan_id || null;
}

async function findInviteGeneration(connection, accountId, clanId) {
  const [inviteRows] = await connection.query(
    `SELECT generation FROM invitations
     WHERE LOWER(TRIM(email)) = (SELECT LOWER(TRIM(email)) FROM accounts WHERE id = ? LIMIT 1)
       AND status = 'accepted'
       AND clan_id = ?
     ORDER BY accepted_at DESC, id DESC
     LIMIT 1`,
    [accountId, clanId]
  ).catch((error) => {
    if (error?.code === "ER_NO_SUCH_TABLE" || error?.code === "ER_BAD_FIELD_ERROR") return [[]];
    throw error;
  });
  return inviteRows?.[0]?.generation;
}

async function updateProfilePerson(connection, account, fields) {
  // Chỉ dùng tên cột từ danh sách cố định trong profileFields.
  const assignments = Object.keys(fields).map(key => `${key} = ?`);
  if (assignments.length) {
    await connection.query(`UPDATE people SET ${assignments.join(", ")} WHERE id = ?`,
      [...Object.values(fields), account.person_id]);
  }
  return account.person_id;
}

async function createProfilePerson(connection, account, clanId, fields, generation) {
  const [created] = await connection.query(
    `INSERT INTO people
      (clan_id, display_name, surname, middle_name, first_name, gender, birth_date,
       phone, address, hometown, bio, avatar_url, email, generation, is_living)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [clanId, fields.display_name, fields.surname, fields.middle_name, fields.first_name, fields.gender,
      fields.birth_date ?? null, fields.phone ?? null, fields.address ?? null, fields.hometown ?? null,
      fields.bio ?? null, fields.avatar_url ?? null, account.email, generation || 1]
  );
  await connection.query("UPDATE accounts SET person_id = ? WHERE id = ?", [created.insertId, account.id]);
  return created.insertId;
}

async function completeProfile(connection, accountId, clanId, personId, alreadyMember) {
  await connection.query("UPDATE accounts SET profile_completed = 1 WHERE id = ?", [accountId]);
  try {
    await linkAccountClan(connection, { accountId, clanId, personId, alreadyMember });
  } catch (error) {
    if (error?.code !== "ER_NO_SUCH_TABLE") throw error;
  }

  const [rows] = await connection.query(
    `SELECT a.id, a.email, a.person_id, a.role_id, a.status, a.profile_completed, p.display_name, p.gender, p.generation
     FROM accounts a LEFT JOIN people p ON p.id = a.person_id
     WHERE a.id = ? LIMIT 1`, [accountId]
  );
  return rows[0];
}

module.exports = {
  ensureAccountPeopleTable, getAccountBaseContext, findSavedViewPerson, findContextPerson, findClan, listContextPeople,
  findPersonForUpdate, hasOtherOwner, setDefaultPerson, findAccountForUpdate, findMembershipClan,
  findInviteClan, findInviteGeneration, updateProfilePerson, createProfilePerson, completeProfile,
};
