const db = require('../../config/db');

const expenseYear = (column) => `YEAR(TIMESTAMPADD(SECOND, UNIX_TIMESTAMP(${column}), '1970-01-01 07:00:00'))`;

async function overviewTotals(clanId) {
    const [incomeResult] = await db.query(
        "SELECT SUM(amount) as total_income FROM event_contributions WHERE clan_id = ? AND status = 'approved'",
        [clanId]
    );

    const [expenseResult] = await db.query(
        "SELECT SUM(amount) as total_expense FROM event_costs WHERE clan_id = ? AND status = 'approved'",
        [clanId]
    );
    return { incomeResult, expenseResult };
}

async function yearlyTotals(clanId) {
    const [incomeByYear] = await db.query(
        "SELECT YEAR(contribution_date) as year, SUM(amount) as total FROM event_contributions WHERE clan_id = ? AND status = 'approved' GROUP BY year ORDER BY year ASC",
        [clanId]
    );

    const [expenseByYear] = await db.query(
        `SELECT ${expenseYear('created_at')} as year, SUM(amount) as total FROM event_costs WHERE clan_id = ? AND status = 'approved' GROUP BY year ORDER BY year ASC`,
        [clanId]
    );
    return { incomeByYear, expenseByYear };
}

async function categoryAndCampaignStats(clanId, curYear, prevYear) {
    const [categoryStats] = await db.query(`
            SELECT 
                category,
                ${expenseYear('created_at')} as year,
                SUM(amount) as total
            FROM event_costs
            WHERE clan_id = ? AND status = 'approved' AND ${expenseYear('created_at')} IN (?, ?)
            GROUP BY category, year
        `, [clanId, curYear, prevYear]);

    const [campaignStats] = await db.query(`
            SELECT id, name, year, amount_per_member, contribution_unit_definition, target_goal
            FROM fund_campaigns
            WHERE clan_id = ? AND year = ?
        `, [clanId, curYear]);
    return { categoryStats, campaignStats };
}

async function exportRows(clanId, campaign_id, year) {
    let incomeQuery = `
            SELECT 
                ec.contribution_date,
                p.display_name,
                ec.amount,
                ec.method,
                ec.note,
                fc.name as campaign
            FROM event_contributions ec
            LEFT JOIN people p ON ec.person_id = p.id
            LEFT JOIN fund_campaigns fc ON ec.campaign_id = fc.id
            WHERE ec.clan_id = ? AND ec.status = 'approved'
        `;

    let expenseQuery = `
            SELECT 
                ex.created_at,
                ex.item_name,
                ex.amount,
                ex.category,
                ex.note,
                ex.recipient_note,
                rp.display_name as recipient_name,
                ex.paid_to_manager
            FROM event_costs ex
            LEFT JOIN people rp ON ex.recipient_person_id = rp.id
            WHERE ex.clan_id = ? AND ex.status = 'approved'
        `;

    let params = [clanId];

    if (campaign_id) {
        incomeQuery += " AND ec.campaign_id = ?";
        expenseQuery += " AND ex.campaign_id = ?";
        params.push(campaign_id);
    } else if (year) {
        incomeQuery += " AND YEAR(ec.contribution_date) = ?";
        expenseQuery += ` AND ${expenseYear('ex.created_at')} = ?`;
        params.push(year);
    }

    const [income] = await db.query(incomeQuery, params);
    const [expense] = await db.query(expenseQuery, params);
    return { income, expense };
}

module.exports = { overviewTotals, yearlyTotals, categoryAndCampaignStats, exportRows };
