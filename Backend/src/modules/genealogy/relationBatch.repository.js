// Chỉ dùng tên bảng và cột cố định trong repository. Mọi giá trị đều đi qua tham số.
function* batches(rows, size = 400) {
    for (let i = 0; i < rows.length; i += size) yield rows.slice(i, i + size);
}

async function insertRows(connection, sql, rows) {
    for (const batch of batches(rows)) {
        const tuple = '(' + batch[0].map(() => '?').join(', ') + ')';
        await connection.query(sql + ' VALUES ' + batch.map(() => tuple).join(', '), batch.flat());
    }
}

async function updateRows(connection, table, keys, fields, rows) {
    for (const batch of batches(rows)) {
        const params = [];
        const match = keys.map(key => key + ' = ?').join(' AND ');
        const assignments = fields.map(field => {
            const cases = batch.map(row => {
                params.push(...keys.map(key => row[key]), row[field]);
                return 'WHEN ' + match + ' THEN ?';
            });
            return `${field} = CASE ${cases.join(' ')} ELSE ${field} END`;
        });
        const tuple = '(' + keys.map(() => '?').join(', ') + ')';
        const where = `(${keys.join(', ')}) IN (${batch.map(() => tuple).join(', ')})`;
        for (const row of batch) params.push(...keys.map(key => row[key]));
        await connection.query(`UPDATE ${table} SET ${assignments.join(', ')} WHERE ${where}`, params);
    }
}

module.exports = { batches, insertRows, updateRows };
