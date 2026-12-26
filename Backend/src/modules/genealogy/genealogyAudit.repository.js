const db = require('../../config/db');
const { batches } = require('./relationBatch.repository');

async function confirmedKeys(clanId, keys) {
    const result = new Set();
    for (const chunk of batches([...new Set(keys)])) {
        const [rows] = await db.query(
            `SELECT DISTINCT issue_key FROM genealogy_relation_overrides
             WHERE clan_id = ? AND issue_key IN (?) LIMIT ?`, [clanId, chunk, chunk.length]
        );
        for (const row of rows) result.add(row.issue_key);
    }
    return result;
}

async function listOverrides(clanId, limit) {
    const [rows] = await db.query(
        `
        SELECT o.id, o.action, o.issue_code, o.severity, o.message, o.person_ids, o.family_id, o.reason,
               o.source_type, o.source_note, o.created_at, o.account_id,
               COALESCE(p.display_name, a.email) AS confirmed_by
        FROM genealogy_relation_overrides o
        LEFT JOIN accounts a ON a.id = o.account_id
        LEFT JOIN people p ON p.id = a.person_id
        WHERE o.clan_id = ?
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT ?
        `,
        [clanId, limit]
    );
    return rows;
}

module.exports = { confirmedKeys, listOverrides };
