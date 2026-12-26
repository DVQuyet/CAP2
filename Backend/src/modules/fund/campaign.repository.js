const db = require('../../config/db');

function listCampaigns(clanId) {
    return db.query(
        'SELECT * FROM fund_campaigns WHERE clan_id = ? ORDER BY year DESC, created_at DESC',
        [clanId]
    );
}

function listCampaignMembers(clanId) {
    return db.query(
        `SELECT DISTINCT a.id, a.role_id
         FROM accounts a
         LEFT JOIN people p ON a.person_id = p.id
         LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
         WHERE (p.clan_id = ? OR ac.clan_id = ?) AND a.status = 'active'`,
        [clanId, clanId]
    );
}

function insertCampaignNotifications(members, title, message) {
    return db.query(
        `INSERT INTO notifications (receiver_account_id, type, title, message, link_url) VALUES ${members.map(() => '(?, ?, ?, ?, ?)').join(', ')}`,
        members.flatMap((member) => [member.id, 'new_campaign', title, message, member.link_url])
    );
}

function insertCampaign({
    clanId, name, description, target_goal, year, amount_per_member, deadline,
    contribution_unit_definition, bank_name, bank_account, bank_owner, qr_code_media_id
}) {
    return db.query(
        `INSERT INTO fund_campaigns
                (
                    clan_id,
                    name,
                    description,
                    target_goal,
                    year,
                    amount_per_member,
                    deadline,
                    contribution_unit_definition,
                    bank_name,
                    bank_account,
                    bank_owner,
                    qr_code_media_id,
                    status
                ) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
        [
            clanId,
            name,
            description,
            target_goal || 0,
            year,
            amount_per_member,
            deadline,
            contribution_unit_definition,
            bank_name,
            bank_account,
            bank_owner,
            qr_code_media_id || null
        ]
    );
}

function updateCampaign({ status, amount_per_member, name, deadline, id, clanId }) {
    return db.query(
        `UPDATE fund_campaigns 
             SET status = COALESCE(?, status), 
                 amount_per_member = COALESCE(?, amount_per_member),
                 name = COALESCE(?, name),
                 deadline = COALESCE(?, deadline)
             WHERE id = ? AND clan_id = ?`,
        [
            status,
            amount_per_member,
            name,
            deadline,
            id,
            clanId
        ]
    );
}

function findCampaign(id) {
    return db.query(
        'SELECT * FROM fund_campaigns WHERE id = ?',
        [id]
    );
}

function campaignCollected(id, clanId) {
    return db.query(
        "SELECT SUM(amount) as total, COUNT(DISTINCT person_id) as paid_count FROM event_contributions WHERE campaign_id = ? AND clan_id = ? AND status = 'approved'",
        [id, clanId]
    );
}

module.exports = {
    listCampaigns,
    listCampaignMembers,
    insertCampaignNotifications,
    insertCampaign,
    updateCampaign,
    findCampaign,
    campaignCollected,
};
