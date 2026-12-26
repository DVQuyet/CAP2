const { db } = require('./common.service');

const NO_TABLE_OR_COLUMN_PURGE = new Set(['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR']);

const queryMaybePurge = async(connection, sql, params = []) => {
    try {
        return await connection.query(sql, params);
    } catch (error) {
        if (NO_TABLE_OR_COLUMN_PURGE.has(error.code)) {
            return [{ affectedRows: 0 }, []];
        }
        throw error;
    }
};

function lockPeople(connection, ids) {
    return connection.query('SELECT id, clan_id FROM people WHERE id IN (?) FOR UPDATE', [ids]);
}

async function purgeAccount(connection, accountId) {
    await queryMaybePurge(connection, 'DELETE FROM account_clans WHERE account_id = ?', [accountId]);
    return queryMaybePurge(connection, 'DELETE FROM accounts WHERE id = ?', [accountId]);
}

function deleteArchive(connection, archiveId) {
    return connection.query('DELETE FROM archived_members WHERE id = ?', [archiveId]);
}

function listArchives(clanId) {
    let sql = `
            SELECT id, account_id, archived_by_account_id, clan_id, archived_reason, archived_at,
                   JSON_EXTRACT(person_json, '$.id') AS person_id,
                   JSON_UNQUOTE(JSON_EXTRACT(person_json, '$.display_name')) AS display_name,
                   JSON_UNQUOTE(JSON_EXTRACT(account_json, '$.email')) AS email,
                   JSON_UNQUOTE(JSON_EXTRACT(person_json, '$.surname')) AS surname,
                   JSON_UNQUOTE(JSON_EXTRACT(person_json, '$.middle_name')) AS middle_name,
                   JSON_UNQUOTE(JSON_EXTRACT(person_json, '$.first_name')) AS first_name
            FROM archived_members
        `;
    const params = [];
    if (clanId !== null) {
        sql += ' WHERE clan_id = ?';
        params.push(clanId);
    }
    sql += ' ORDER BY archived_at DESC, id DESC';
    return db.query(sql, params);
}

function findPersonForArchive(conn, personId) {
    return conn.query(
        'SELECT id, display_name, surname, middle_name, first_name FROM people WHERE id = ? LIMIT 1',
        [personId]
    );
}

function saveArchive(conn, targetAccountId, actorId, context, reason, personRows) {
    return conn.query(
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
            actorId,
            context.clan_id ?? null,
            reason,
            JSON.stringify({ email: context.account_email }),
            personRows[0] ? JSON.stringify(personRows[0]) : null,
        ]
    );
}

function lockTargets(connection, accountIds, personIds) {
    return connection.query(
        `SELECT a.id AS account_id, a.role_id, p.clan_id FROM accounts a
         LEFT JOIN people p ON p.id = a.person_id
         WHERE a.id IN (?) OR a.person_id IN (?) FOR UPDATE`,
        [accountIds.length ? accountIds : [null], personIds.length ? personIds : [null]]
    );
}

function lockForDeletion(connection, archiveId) {
    return connection.query(
        'SELECT id, account_id, clan_id, person_json FROM archived_members WHERE id = ? LIMIT 1 FOR UPDATE', [archiveId]
    );
}

function lockAllForDeletion(connection, managerClanId) {
    let sql = 'SELECT id, account_id, clan_id, person_json FROM archived_members';
    const params = [];
    if (managerClanId != null) {
        sql += ' WHERE clan_id = ?';
        params.push(managerClanId);
    }
    return connection.query(sql + ' FOR UPDATE', params);
}

function lockForRestore(conn, archiveId) {
    return conn.query(
        'SELECT account_id, clan_id, person_json FROM archived_members WHERE id = ? LIMIT 1 FOR UPDATE', [archiveId]
    );
}

module.exports = {
    lockPeople,
    purgeAccount,
    deleteArchive,
    listArchives,
    findPersonForArchive,
    saveArchive,
    lockTargets,
    lockForDeletion,
    lockAllForDeletion,
    lockForRestore,
};
