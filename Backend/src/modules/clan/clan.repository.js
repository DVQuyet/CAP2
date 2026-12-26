const db = require('../../config/db');

const DETAIL_COLUMNS = ['history', 'hall_address'];

// Lịch sử, địa chỉ nhà thờ họ: không gửi thì giữ nguyên, gửi trống thì xóa.
function updateClanDetails(clanId, clanName, details = {}) {
    const sent = DETAIL_COLUMNS.filter((column) => details[column] !== undefined);
    const values = sent.map((column) => String(details[column] ?? '').trim() || null);
    return db.query(
        `UPDATE clans SET ${['clan_name', ...sent].map((column) => `${column} = ?`).join(', ')} WHERE id = ?`,
        [clanName, ...values, clanId]
    );
}

module.exports = { updateClanDetails };
