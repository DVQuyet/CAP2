const BATCH_SIZE = 400;

// Khóa dòng người để không ai chuyển họ giữa lúc kiểm và lúc ghi.
async function readClans(connection, ids) {
    const result = new Map();
    for (let start = 0; start < ids.length; start += BATCH_SIZE) {
        const chunk = ids.slice(start, start + BATCH_SIZE);
        const condition = chunk.length === 1 ? 'id = ? LIMIT 1' : 'id IN (?) LIMIT ?';
        const [rows] = await connection.query(
            `SELECT id, clan_id FROM people WHERE ${condition} FOR UPDATE`,
            chunk.length === 1 ? chunk : [chunk, chunk.length]
        );
        for (const row of rows) result.set(Number(row.id), row);
    }
    return result;
}

// clanId: chỉ ghi lên người còn ở dòng họ này lúc ghi; bỏ trống khi không xác định được dòng họ. Trả số người được ghi.
async function writePositions(connection, positions, includeOrder, clanId) {
    const fields = ['tree_x', 'tree_y', ...(includeOrder ? ['display_order'] : [])];
    const [inClan, scope] = clanId == null ? ['', []] : ['clan_id = ? AND ', [clanId]];
    let written = 0;
    for (let start = 0; start < positions.length; start += BATCH_SIZE) {
        const batch = positions.slice(start, start + BATCH_SIZE);
        if (batch.length === 1) {
            const [item] = batch;
            const [result] = await connection.query(
                `UPDATE people SET ${fields.map(key => key + ' = ?').join(', ')} WHERE ${inClan}id = ?`,
                [...fields.map(key => item[key]), ...scope, item.person_id]
            );
            written += result?.affectedRows ?? 1;
            continue;
        }
        const cases = batch.map(() => 'WHEN ? THEN ?').join(' ');
        const assignments = fields.map(key => `${key} = CASE id ${cases} END`);
        const values = fields.flatMap(key => batch.flatMap(item => [item.person_id, item[key]]));
        const [result] = await connection.query(
            `UPDATE people SET ${assignments.join(', ')} WHERE ${inClan}id IN (?)`,
            [...values, ...scope, batch.map(item => item.person_id)]
        );
        written += result?.affectedRows ?? batch.length;
    }
    return written;
}

async function lockSettings(connection, clanId, accountId) {
    await connection.query(
        `INSERT IGNORE INTO tree_layout_settings (clan_id, line_routes, card_sizes, updated_by_account_id)
         VALUES (?, ?, ?, ?)`,
        [clanId, '{}', '{}', accountId]
    );
    const [settingsRows] = await connection.query(
        'SELECT line_routes, card_sizes FROM tree_layout_settings WHERE clan_id = ? LIMIT 1 FOR UPDATE',
        [clanId]
    );
    return settingsRows[0] || {};
}

async function saveSettings(connection, clanId, accountId, nextLineRoutes, nextCardSizes) {
    await connection.query(
        `
        INSERT INTO tree_layout_settings (clan_id, line_routes, card_sizes, updated_by_account_id)
        VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          line_routes = VALUES(line_routes),
          card_sizes = VALUES(card_sizes),
          updated_by_account_id = VALUES(updated_by_account_id),
          updated_at = CURRENT_TIMESTAMP
        `,
        [clanId, JSON.stringify(nextLineRoutes || {}), JSON.stringify(nextCardSizes || {}), accountId]
    );
}

function saveStyle(connection, clanId, treeStyle) {
    return connection.query('UPDATE clans SET tree_style = ? WHERE id = ?', [JSON.stringify(treeStyle), clanId]);
}

module.exports = { readClans, writePositions, lockSettings, saveSettings, saveStyle };
