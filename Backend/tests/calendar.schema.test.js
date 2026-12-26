// Lịch không tự sửa schema, không cập nhật bảng events lúc xử lý request; phần đó nằm ở migration và chạy lại được.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { splitSqlStatements, BASELINE } = require('../scripts/sqlFiles');
const { STEPS } = require('../src/shared/schema/registry');

const loadFreshCalendar = () => {
    delete require.cache[require.resolve('../src/modules/calendar/calendar.controller')];
    return require('../src/modules/calendar/calendar.controller');
};
const reqOf = (extra) => ({ user: { id: 9, role_id: 2 }, params: { id: '5' }, query: {}, body: {}, app: { locals: {} }, ...extra });

test('mở, tạo, sửa, xóa, nhắc lịch: không ALTER/CREATE, không cập nhật events của dòng họ khác, kể cả khi DB thiếu cột', async () => {
    const calendar = loadFreshCalendar();
    const run = async (fn) => {
        const mock = createMockDb((sql) => {
            if (/^SHOW COLUMNS/.test(sql)) return [[]];
            if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 4 }]];
            if (/^INSERT INTO calendar_events/.test(sql)) return [{ insertId: 5 }];
            if (/^SELECT \* FROM calendar_events WHERE id/.test(sql)) return [[{ id: 5, clan_id: 4, creator_account_id: 9, title: 'A', event_date: '2099-01-01', visibility: 'global' }]];
            return [[]];
        });
        await fn();
        return mock.find(/^(ALTER|CREATE|DROP) .*(events|calendar_events)|^UPDATE events/).map((call) => call.sql);
    };
    for (const method of ['listEvents', 'createEvent', 'updateEvent', 'deleteEvent', 'runDueReminders']) {
        const res = mockRes();
        assert.deepEqual(await run(() => calendar[method](reqOf({ body: { title: 'A', date: '2099-01-01' } }), res)), [], method);
        assert.ok(res.statusCode < 300, `${method}: ${res.statusCode}`);
    }
    assert.deepEqual(await run(() => calendar.processDueReminders()), []);
    assert.ok(!STEPS.some(([, modulePath]) => /modules\/calendar\//.test(modulePath)), 'registry không còn bước ensure của lịch');
});

test('dò cột: lỗi DB nhất thời không bị nhớ thành "chưa có cột" (tránh lưu lịch mà mất người gắn, mất lặp hằng năm)', async () => {
    const { hasPersonLinkColumns } = loadFreshCalendar();
    createMockDb(() => { throw Object.assign(new Error('mất kết nối'), { code: 'PROTOCOL_CONNECTION_LOST' }); });
    await assert.rejects(hasPersonLinkColumns());
    createMockDb(() => [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]]);
    assert.equal(await hasPersonLinkColumns(), true);
});

// ---- Migration ----
const FILE = '2026_12_26_calendar_runtime_schema.sql';
const statements = () => splitSqlStatements(fs.readFileSync(path.join(__dirname, '..', '..', 'database', 'migrations', FILE), 'utf8'));

// DB giả vừa đủ cho kiểu câu "SET @has / SET @ddl := IF / PREPARE / EXECUTE". Trả các DDL đã chạy.
function applyMigration(tables) {
    const vars = {};
    const executed = [];
    for (const raw of statements()) {
        const sql = raw.replace(/\s+/g, ' ');
        const has = sql.match(/^SET @has := .*INFORMATION_SCHEMA\.(COLUMNS|STATISTICS) WHERE TABLE_SCHEMA = DATABASE\(\) AND TABLE_NAME = '(\w+)' AND (?:COLUMN|INDEX)_NAME = '(\w+)'\)$/);
        if (has) { vars.has = tables[has[2]][has[1] === 'COLUMNS' ? 'columns' : 'indexes'].includes(has[3]) ? 1 : 0; continue; }
        const ddl = sql.match(/^SET @ddl := IF\(@has = 0, '((?:[^']|'')+)', 'SELECT 1'\)$/);
        if (ddl) { vars.ddl = vars.has === 0 ? ddl[1].replace(/''/g, "'") : 'SELECT 1'; continue; }
        if (/^(PREPARE stmt FROM @ddl|DEALLOCATE PREPARE stmt)$/.test(sql)) continue;
        if (/^UPDATE events SET /.test(sql)) { assert.ok(['start_date', 'end_date'].every((c) => tables.events.columns.includes(c))); continue; }
        assert.equal(sql, 'EXECUTE stmt');
        if (vars.ddl === 'SELECT 1') continue;
        executed.push(vars.ddl);
        const column = vars.ddl.match(/^ALTER TABLE (\w+) ADD COLUMN (\w+) .* AFTER (\w+)$/);
        if (column) {
            assert.ok(tables[column[1]].columns.includes(column[3]), `AFTER ${column[3]} phải là cột đã có`);
            tables[column[1]].columns.push(column[2]);
            continue;
        }
        const index = vars.ddl.match(/^CREATE INDEX (\w+) ON (\w+) \(([^)]+)\)$/);
        assert.ok(index, `câu lạ: ${vars.ddl}`);
        for (const name of index[3].split(', ')) assert.ok(tables[index[2]].columns.includes(name), `chỉ mục cần cột ${name}`);
        tables[index[2]].indexes.push(index[1]);
    }
    return executed;
}

test('migration nâng DB cũ đủ cột và chỉ mục lịch cần; chạy lại không đổi gì', () => {
    assert.ok(FILE > BASELINE, 'tên phải sau mốc thì npm run migrate mới chạy');
    const tables = {
        calendar_events: { columns: ['id', 'clan_id', 'creator_account_id', 'title', 'event_date', 'event_time', 'type', 'note', 'reminder_days'], indexes: [] },
        events: { columns: ['id', 'clan_id', 'title', 'event_date', 'description'], indexes: [] },
    };
    assert.equal(applyMigration(tables).length, 8);
    for (const name of ['visibility', 'person_id', 'repeat_yearly']) assert.ok(tables.calendar_events.columns.includes(name), name);
    for (const name of ['start_date', 'end_date', 'status']) assert.ok(tables.events.columns.includes(name), name);
    assert.deepEqual([...tables.calendar_events.indexes, ...tables.events.indexes], ['idx_calendar_events_visibility', 'idx_events_clan_range']);
    assert.deepEqual(applyMigration(tables), []);
});
