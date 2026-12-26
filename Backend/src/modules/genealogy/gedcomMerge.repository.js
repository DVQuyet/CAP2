const { updateRows } = require('./relationBatch.repository');
const { fields } = require('./gedcomImport.repository');

// Chỉ gom các hồ sơ cùng thiếu một nhóm trường để không ghi đè dữ liệu sẵn có.
async function updatePeople(conn, clanId, changes) {
    const groups = new Map();
    for (const [id, values] of changes) {
        const columns = fields.filter(key => Object.hasOwn(values, key));
        const signature = columns.join(',');
        if (!groups.has(signature)) groups.set(signature, { columns, rows: [] });
        groups.get(signature).rows.push({ clan_id: clanId, id, ...values });
    }
    for (const { columns, rows } of groups.values()) {
        if (rows.length === 1) {
            const [{ id }] = rows;
            await conn.query('UPDATE people SET ? WHERE clan_id = ? AND id = ?', [changes.get(id), clanId, id]);
        } else {
            await updateRows(conn, 'people', ['clan_id', 'id'], columns, rows);
        }
    }
}

module.exports = { updatePeople };
