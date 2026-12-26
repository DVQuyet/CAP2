const db = require('../../config/db');
const { vietnamToday } = require('../../shared/utils/vietnamDate');
const { bindMoment } = require('./fundImport.repository');

async function findAccountPersonId(accountId) {
    const [rows] = await db.query('SELECT person_id FROM accounts WHERE id = ?', [accountId]);
    return rows[0]?.person_id;
}

// Kiểm tra id (người, đợt quỹ, sự kiện) thuộc đúng dòng họ trước khi ghi sổ quỹ.
const CLAN_SCOPED_TABLES = { people: 'people', fund_campaigns: 'fund_campaigns', events: 'events' };
const belongsToClan = async (table, id, clanId) => {
    if (id === null || id === undefined || id === '') return true;
    const tableName = CLAN_SCOPED_TABLES[table];
    const numericId = Number(id);
    if (!tableName || !Number.isInteger(numericId) || numericId <= 0) return false;
    const [rows] = await db.query(`SELECT 1 FROM ${tableName} WHERE id = ? AND clan_id = ? LIMIT 1`, [numericId, clanId]);
    return rows.length > 0;
};

// Ảnh chuyển khoản có số tài khoản: chỉ trả cho quản lý và người nộp khoản đó.
function listIncome(clanId, isManager, currentUserPersonId) {
    let incomeQuery = `
            SELECT 
                ec.id, ec.amount, ec.contribution_date as date, ec.note, ec.method,
                'income' as type, ec.status, p.display_name as person_name, fc.name as campaign_name,
                ${isManager ? 'ec.evidence_media_id, ec.manager_note' : 'CASE WHEN ec.person_id = ? THEN ec.evidence_media_id END AS evidence_media_id'}
            FROM event_contributions ec
            LEFT JOIN people p ON ec.person_id = p.id
            LEFT JOIN fund_campaigns fc ON ec.campaign_id = fc.id
            WHERE ec.clan_id = ?
        `;
    const incomeParams = isManager ? [clanId] : [currentUserPersonId, clanId];

    if (!isManager) {
        incomeQuery += " AND (ec.status = 'approved' OR ec.person_id = ?)";
        incomeParams.push(currentUserPersonId);
    }

    return db.query(incomeQuery, incomeParams);
}

function listExpenses(clanId, isManager) {
    let expenseQuery = `
            SELECT 
                ex.id, ex.amount, ex.created_at as date, ex.item_name as note, ex.method,
                'expense' as type, ex.status, rp.display_name as person_name, fc.name as campaign_name,
                ex.recipient_note, ex.paid_to_manager${isManager ? ', ex.evidence_media_id' : ''}
            FROM event_costs ex
            LEFT JOIN fund_campaigns fc ON ex.campaign_id = fc.id
            LEFT JOIN people rp ON ex.recipient_person_id = rp.id
            WHERE ex.clan_id = ?
        `;
    let expenseParams = [clanId];

    if (!isManager) {
        expenseQuery += " AND ex.status = 'approved'";
    }

    return db.query(expenseQuery, expenseParams);
}

function insertIncome({
    clanId, event_id, campaign_id, finalPersonId, validAmount, date, method, note, finalStatus
}) {
    return db.query(
        `INSERT INTO event_contributions 
                (clan_id, event_id, campaign_id, person_id, amount, contribution_date, method, note, status) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            clanId,
            event_id || null,
            campaign_id || null,
            finalPersonId || null,
            validAmount,
            date || vietnamToday(),
            method || 'Tiền mặt',
            note,
            finalStatus
        ]
    );
}

function insertExpense({
    clanId, event_id, campaign_id, recipient_person_id, note, validAmount, recipient_note,
    paid_to_manager, date, category, finalStatus, method
}) {
    return db.query(
        `INSERT INTO event_costs 
                (
                    clan_id,
                    event_id,
                    campaign_id,
                    recipient_person_id,
                    item_name,
                    amount,
                    note,
                    recipient_note,
                    paid_to_manager,
                    created_at,
                    category,
                    status,
                    method
                ) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            clanId,
            event_id || null,
            campaign_id || null,
            recipient_person_id || null,
            [...String(note || '')].slice(0, 255).join(''), // tên khoản chi ngắn hơn ghi chú
            validAmount,
            note,
            recipient_note || null,
            paid_to_manager ? 1 : 0,
            date || bindMoment(new Date()), // giây Unix: không lệch khi máy Node và phiên DB khác múi giờ
            category || 'Khác',
            finalStatus,
            method || 'Tiền mặt'
        ]
    );
}

function findPerson(personId) {
    return db.query(
        'SELECT clan_id, display_name FROM people WHERE id = ?',
        [personId]
    );
}

function insertPaymentReport({ clan_id, campaign_id, personId, amount, method, note, evidence_media_id }) {
    return db.query(
        `INSERT INTO event_contributions 
                (
                    clan_id,
                    campaign_id,
                    person_id,
                    amount,
                    contribution_date,
                    method,
                    note,
                    status,
                    evidence_media_id
                ) 
             VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
            clan_id,
            campaign_id,
            personId,
            amount,
            vietnamToday(),
            method || 'Chuyển khoản',
            note,
            evidence_media_id || null
        ]
    );
}

function listManagers(clan_id) {
    return db.query(
        "SELECT a.id FROM accounts a JOIN people p ON a.person_id = p.id WHERE p.clan_id = ? AND a.role_id = 2",
        [clan_id]
    );
}

function insertPaymentNotification(accountId, title, message) {
    return db.query(
        "INSERT INTO notifications (receiver_account_id, type, title, message, link_url) VALUES (?, ?, ?, ?, ?)",
        [
            accountId,
            'payment_report',
            title,
            message,
            '/manager/fund'
        ]
    );
}

function updatePaymentStatus(status, manager_note, transaction_id, clanId) {
    return db.query(
        "UPDATE event_contributions SET status = ?, manager_note = ? WHERE id = ? AND clan_id = ? AND status = 'pending'",
        [
            status,
            manager_note || null,
            transaction_id,
            clanId
        ]
    );
}

module.exports = {
    findAccountPersonId,
    belongsToClan,
    listIncome,
    listExpenses,
    insertIncome,
    insertExpense,
    findPerson,
    insertPaymentReport,
    listManagers,
    insertPaymentNotification,
    updatePaymentStatus,
};
