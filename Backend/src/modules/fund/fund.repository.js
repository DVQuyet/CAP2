const db = require('../../config/db');
const { vietnamToday } = require('../../shared/utils/vietnamDate');
// Schema đã có trong init.sql và các migration quỹ. Chỉ kiểm tra, không sửa bảng khi có request.
let schemaCheck;
function ensureEventCostRecipientColumns() {
    if (!schemaCheck) {
        schemaCheck = checkFundColumns().catch(error => {
            schemaCheck = undefined;
            throw error;
        });
    }
    return schemaCheck;
}

async function checkFundColumns() {
    const required = ['recipient_person_id', 'recipient_note', 'paid_to_manager', 'status', 'method', 'evidence_media_id'];
    const [columns] = await db.query(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
          AND ((TABLE_NAME = 'event_costs' AND COLUMN_NAME IN (?))
            OR (TABLE_NAME = 'fund_campaigns' AND COLUMN_NAME = 'target_goal'))
    `, [required]);
    const existing = new Set(columns.map(c => c.COLUMN_NAME));
    if (![...required, 'target_goal'].every(name => existing.has(name))) {
        throw new Error('Thiếu cột quỹ. Kiểm tra migration của cơ sở dữ liệu.');
    }
}

async function campaignTransactions(id, clanId, isManager, accountId) {
    const params = [id, clanId];
    if (!isManager) {
        const [rows] = await db.query('SELECT person_id FROM accounts WHERE id = ?', [accountId]);
        params.push(rows[0]?.person_id ?? null);
    }
    const [transactions] = await db.query(`
        SELECT ec.id, ec.clan_id, ec.event_id, ec.campaign_id, ec.person_id, ec.amount,
               ec.contribution_date, ec.method, ec.note, ec.created_at, ec.status, p.display_name as person_name
               ${isManager ? ', ec.manager_note, ec.evidence_media_id, m.id as media_id' : ''}
        FROM event_contributions ec
        JOIN people p ON ec.person_id = p.id
        ${isManager ? 'LEFT JOIN media_files m ON ec.evidence_media_id = m.id' : ''}
        WHERE ec.campaign_id = ? AND ec.clan_id = ?
          ${isManager ? '' : "AND (ec.status = 'approved' OR ec.person_id = ?)"}
        ORDER BY ec.created_at DESC
    `, params);
    return transactions;
}

async function contributionCounts(clanId, definitions) {
    const counts = {};
    if (definitions.has('males_only') || definitions.has('adults_all')) {
        const [rows] = await db.query(`
            SELECT COUNT(CASE WHEN gender = 1 THEN 1 END) AS males_only,
                   COUNT(CASE WHEN TIMESTAMPDIFF(YEAR, birth_date, ?) >= 18 THEN 1 END) AS adults_all
            FROM people WHERE clan_id = ? AND is_living = 1
        `, [vietnamToday(), clanId]);
        Object.assign(counts, rows[0]);
    }
    if (definitions.has('per_family')) {
        const [rows] = await db.query('SELECT COUNT(*) as count FROM families WHERE clan_id = ?', [clanId]);
        counts.per_family = rows[0].count;
    }
    return counts;
}

async function campaignTotals(clanId, ids, expenses = false) {
    const table = expenses ? 'event_costs' : 'event_contributions';
    const [rows] = await db.query(`
        SELECT campaign_id, SUM(amount) AS total FROM ${table}
        WHERE clan_id = ? AND status = 'approved' AND campaign_id IN (?)
        GROUP BY campaign_id
    `, [clanId, ids]);
    return new Map(rows.map(row => [row.campaign_id, row.total]));
}

module.exports = { ensureEventCostRecipientColumns, campaignTransactions, contributionCounts, campaignTotals };
