const { raw } = require('mysql2');
const db = require('../../config/db');

const BATCH_SIZE = 250;

// Ghi thời điểm bằng giây Unix: mysql2 đổi Date theo múi giờ máy chủ, có thể khác múi giờ phiên DB.
const bindMoment = (value) => (value instanceof Date ? raw(`FROM_UNIXTIME(${Math.floor(value.getTime() / 1000)})`) : value);

async function insertBatches(connection, sql, rows) {
    let count = 0;
    for (let offset = 0; offset < rows.length; offset += BATCH_SIZE) {
        const [result] = await connection.query(sql, [rows.slice(offset, offset + BATCH_SIZE)]);
        count += result.affectedRows;
    }
    return count;
}

async function insertFundRows({ income, expenses }) {
    if (!income.length && !expenses.length) return 0;
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const received = await insertBatches(connection,
            'INSERT INTO event_contributions (clan_id, amount, contribution_date, note, status, method) VALUES ?',
            income);
        const spent = await insertBatches(connection,
            'INSERT INTO event_costs (clan_id, amount, created_at, item_name, category) VALUES ?',
            expenses.map((row) => row.map(bindMoment)));
        await connection.commit();
        return received + spent;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = { insertFundRows, bindMoment };
