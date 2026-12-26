const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BASELINE, listSchemaFiles, splitSqlStatements } = require('../scripts/sqlFiles');

const root = path.resolve(__dirname, '../../database');
const file = '2026_12_26_bo_sung_cot_va_chi_muc.sql';
const read = (dir, name) => splitSqlStatements(fs.readFileSync(path.join(root, dir, name), 'utf8'));

// Lấy cột và chỉ mục từ schema thật của repo, không nạp cấu hình kết nối.
function schema() {
    const tables = {};
    for (const name of listSchemaFiles(path.join(root, 'schema'))) {
        for (const sql of read('schema', name)) {
            const table = sql.match(/^CREATE TABLE IF NOT EXISTS `(\w+)`/);
            if (!table) continue;
            tables[table[1]] = {
                columns: new Set([...sql.matchAll(/^\s*`(\w+)` /gm)].map(m => m[1])),
                indexes: new Set([...sql.matchAll(/^\s*(?:UNIQUE )?KEY `(\w+)`/gm)].map(m => m[1])),
            };
        }
    }
    return tables;
}

const definitions = {
    'notifications.receiver_account_id': 'INT NULL AFTER receiver_person_id',
    'chatbot_messages.hidden_at': 'TIMESTAMP NULL DEFAULT NULL',
};

const indexes = {
    idx_families_father_clan: 'families (father_id, clan_id)',
    idx_families_mother_clan: 'families (mother_id, clan_id)',
    idx_notify_account_unread: 'notifications (receiver_account_id, is_read)',
    idx_contrib_clan_status_date: 'event_contributions (clan_id, status, contribution_date)',
    idx_costs_clan_status_created: 'event_costs (clan_id, status, created_at)',
    idx_contrib_evidence_clan: 'event_contributions (evidence_media_id, clan_id)',
    idx_costs_evidence_clan: 'event_costs (evidence_media_id, clan_id)',
    idx_campaign_qr_clan: 'fund_campaigns (qr_code_media_id, clan_id)',
    idx_chatbot_account_history: 'chatbot_messages (account_id, clan_id, hidden_at, current_member_id, id)',
};

// Chỉ chấp nhận đúng từng khối kiểm tra + DDL đã liệt kê, kể cả khi nhánh đó sẽ bị bỏ qua.
function simulate(tables) {
    const statements = read('migrations', file).map(sql => sql.replace(/\s+/g, ' '));
    const changed = [];
    const seen = new Set();
    while (statements.length) {
        const check = statements.shift();
        const match = check.match(/^SET @has := \(SELECT COUNT\(\*\) FROM INFORMATION_SCHEMA\.(COLUMNS|STATISTICS) WHERE TABLE_SCHEMA = DATABASE\(\) AND TABLE_NAME = '(\w+)' AND (COLUMN|INDEX)_NAME = '(\w+)'\)$/);
        assert.ok(match, check);
        const [, source, table, kind, name] = match;
        const isIndex = kind === 'INDEX';
        assert.equal(source, isIndex ? 'STATISTICS' : 'COLUMNS');
        const key = isIndex ? name : table + '.' + name;
        assert.ok(!seen.has(key), key);
        seen.add(key);
        const { columns, indexes: existing } = tables[table];
        const targets = isIndex ? existing : columns;
        let condition = '@has = 0';
        let ready = true;
        let ddl;
        if (isIndex) {
            const spec = indexes[key];
            assert.ok(spec?.startsWith(table + ' ('), key);
            const fields = spec.slice(table.length + 2, -1).split(', ');
            const complete = fields.every(field => columns.has(field));
            if (statements[0].startsWith('SET @cols')) {
                const names = fields.map(field => "'" + field + "'").join(', ');
                assert.equal(statements.shift(), `SET @cols := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${table}' AND COLUMN_NAME IN (${names}))`);
                assert.equal(statements.shift(), `SET @needed := IF(@has = 0 AND @cols = ${fields.length}, 1, 0)`);
                condition = '@needed = 1';
                ready = complete;
            }
            if (ready) assert.ok(complete, 'Thiếu cột cho ' + key);
            ddl = `CREATE INDEX ${key} ON ${spec}`;
        } else {
            assert.ok(definitions[key], key);
            const after = definitions[key].match(/ AFTER (\w+)$/);
            if (after) assert.ok(columns.has(after[1]));
            ddl = `ALTER TABLE ${table} ADD COLUMN ${name} ${definitions[key]}`;
        }
        assert.equal(statements.shift(), `SET @ddl := IF(${condition}, '${ddl}', 'SELECT 1')`);
        assert.deepEqual(statements.splice(0, 3), ['PREPARE stmt FROM @ddl', 'EXECUTE stmt', 'DEALLOCATE PREPARE stmt']);
        if (ready && !targets.has(name)) {
            targets.add(name);
            changed.push(key);
        }
    }
    assert.deepEqual(seen, new Set([...Object.keys(definitions), ...Object.keys(indexes)]));
    return changed;
}

test('schema mới chỉ cần chỉ mục thường, chạy lại không đổi gì', () => {
    assert.ok(file > BASELINE && file < '2026_12_26_calendar_runtime_schema.sql');
    const tables = schema();
    assert.deepEqual(simulate(tables), Object.keys(indexes).filter(key => key !== 'idx_notify_account_unread'));
    assert.deepEqual(simulate(tables), []);
});

test('schema cũ thêm cột trước chỉ mục, giữ chỉ mục đã tạo và bỏ qua bảng thiếu điều kiện', () => {
    const tables = schema();
    for (const key of Object.keys(definitions)) {
        const [table, column] = key.split('.');
        tables[table].columns.delete(column);
    }
    tables.notifications.indexes.delete('idx_notify_account_unread');
    tables.families.indexes.add('idx_families_father_clan');
    tables.chatbot_messages.columns.delete('current_member_id');
    tables.fund_campaigns.columns.delete('qr_code_media_id');
    const skipped = ['idx_families_father_clan', 'idx_chatbot_account_history', 'idx_campaign_qr_clan'];
    const expected = [...Object.keys(definitions), ...Object.keys(indexes).filter(key => !skipped.includes(key))];
    assert.deepEqual(new Set(simulate(tables)), new Set(expected));
    assert.deepEqual(simulate(tables), []);
});

test('chỉ mục mới không thừa: không là phần đầu của chỉ mục khác, không chứa cột chữ dài', () => {
    const existing = {};
    const types = {};
    for (const name of listSchemaFiles(path.join(root, 'schema'))) {
        for (const sql of read('schema', name)) {
            const table = sql.match(/^CREATE TABLE IF NOT EXISTS `(\w+)`/)?.[1];
            if (!table) continue;
            existing[table] = [...sql.matchAll(/^\s*(?:UNIQUE |PRIMARY )?KEY (?:`(\w+)` )?\(([^)]+)\)/gm)]
                .map(m => ({ name: m[1] || 'PRIMARY', columns: m[2].replace(/`/g, '').split(',') }));
            types[table] = Object.fromEntries([...sql.matchAll(/^\s*`(\w+)` (\w+)/gm)].map(m => [m[1], m[2]]));
        }
    }
    const added = Object.entries(indexes).map(([name, spec]) => {
        const [, table, columns] = spec.match(/^(\w+) \((.+)\)$/);
        return { name, table, columns: columns.split(', ') };
    });
    for (const { name, table, columns } of added) {
        const others = [...existing[table], ...added.filter(item => item.table === table)].filter(item => item.name !== name);
        assert.ok(others.length > 0, table);
        for (const other of others) {
            assert.notDeepEqual(columns, other.columns.slice(0, columns.length), `${name} thừa vì đã có ${other.name}`);
        }
        for (const column of columns) assert.match(types[table][column], /^(int|bigint|tinyint|date|timestamp|enum)$/, `${name}.${column}`);
    }
});
