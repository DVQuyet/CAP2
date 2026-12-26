// DB giả chạy SQL thật trong bộ nhớ (node:sqlite), cho test cần kết quả của câu truy vấn chứ không chỉ nội dung câu.
// Chỉ dịch phần cú pháp MySQL mà module member/me/clan dùng; không thay được lần thử trên MySQL/TiDB.
const { DatabaseSync } = require('node:sqlite');
const db = require('../src/config/db');
const { mockRes } = require('./helpers.mockDb');

const SCHEMA = `
CREATE TABLE clans (id INTEGER PRIMARY KEY, created_at TEXT, clan_name TEXT, history TEXT, hall_address TEXT, tree_style TEXT, genealogy_policy TEXT);
CREATE TABLE people (id INTEGER PRIMARY KEY, clan_id INT, display_name TEXT, first_name TEXT, middle_name TEXT, surname TEXT,
  gender INT, generation INT DEFAULT 1, display_order INT DEFAULT 0, birth_date TEXT, death_date TEXT, is_living INT DEFAULT 1,
  phone TEXT, email TEXT, address TEXT, hometown TEXT, bio TEXT, avatar_url TEXT, avatar_media_id INT, pending_bio TEXT,
  pending_avatar_url TEXT, pending_avatar_media_id INT, moderation_status TEXT DEFAULT 'none', moderation_reason TEXT,
  branch INT, zalo TEXT, facebook TEXT, note TEXT, tree_x INT DEFAULT 0, tree_y INT DEFAULT 0, birth_date_precision TEXT DEFAULT 'exact',
  birth_calendar TEXT DEFAULT 'solar', death_date_precision TEXT DEFAULT 'exact', death_calendar TEXT DEFAULT 'solar',
  death_anniversary_lunar TEXT, source_type TEXT, source_note TEXT);
CREATE TABLE accounts (id INTEGER PRIMARY KEY, email TEXT UNIQUE, password TEXT, person_id INT UNIQUE, role_id INT DEFAULT 3,
  status TEXT DEFAULT 'active', profile_completed INT DEFAULT 1, password_changed_at TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE account_clans (id INTEGER PRIMARY KEY, account_id INT, clan_id INT, person_id INT NOT NULL UNIQUE,
  status TEXT DEFAULT 'pending', created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE (account_id, clan_id));
CREATE TABLE account_people (id INTEGER PRIMARY KEY, account_id INT, person_id INT, clan_id INT, role TEXT DEFAULT 'self',
  is_default INT DEFAULT 0, updated_at TEXT, UNIQUE (account_id, person_id));
CREATE TABLE archived_members (id INTEGER PRIMARY KEY, account_id INT UNIQUE, archived_by_account_id INT, clan_id INT, archived_reason TEXT,
  account_json TEXT, person_json TEXT, archived_at TEXT);
CREATE TABLE families (id INTEGER PRIMARY KEY, clan_id INT, father_id INT, mother_id INT, visibility TEXT DEFAULT 'public',
  marriage_date TEXT, marriage_date_precision TEXT DEFAULT 'exact', relationship_status TEXT DEFAULT 'active', ended_at TEXT,
  ended_at_precision TEXT DEFAULT 'exact', relation_note TEXT, union_type TEXT DEFAULT 'marriage', wife_rank INT, husband_rank INT,
  source_type TEXT, source_note TEXT);
CREATE TABLE children (id INTEGER PRIMARY KEY, family_id INT, person_id INT, sort_order INT DEFAULT 0,
  child_type TEXT DEFAULT 'biological', is_primary_lineage INT DEFAULT 1);
CREATE TABLE posts (id INTEGER PRIMARY KEY, clan_id INT, author_id INT, description TEXT, content TEXT, image_url TEXT,
  image_media_id INT, status TEXT, rejection_reason TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE family_memories (id INTEGER PRIMARY KEY, clan_id INT, author_account_id INT, author_person_id INT, title TEXT, content TEXT,
  media_id INT, media_url TEXT, media_type TEXT, mime_type TEXT, original_filename TEXT, visibility TEXT DEFAULT 'clan',
  scheduled_publish_at TEXT, status TEXT DEFAULT 'approved', rejection_reason TEXT, approved_by_account_id INT, approved_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT);
CREATE TABLE family_memory_readers (id INTEGER PRIMARY KEY, memory_id INT, clan_id INT, reader_account_id INT, reader_person_id INT,
  UNIQUE (memory_id, reader_account_id), UNIQUE (memory_id, reader_person_id));
CREATE TABLE events (id INTEGER PRIMARY KEY, clan_id INT, title TEXT, event_date TEXT, description TEXT);
CREATE TABLE manager_tasks (id INTEGER PRIMARY KEY, manager_account_id INT, clan_id INT, title TEXT, description TEXT, due_date TEXT,
  event_id INT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE manager_task_assignments (id INTEGER PRIMARY KEY, task_id INT, member_account_id INT, member_person_id INT,
  status TEXT DEFAULT 'assigned', assigned_at TEXT, completed_at TEXT);
CREATE TABLE notifications (id INTEGER PRIMARY KEY, receiver_account_id INT, receiver_person_id INT, type TEXT, title TEXT, message TEXT,
  is_read INT DEFAULT 0, link_url TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE tree_layout_settings (clan_id INTEGER PRIMARY KEY, line_routes TEXT, card_sizes TEXT, updated_at TEXT);
CREATE TABLE plans (id INTEGER PRIMARY KEY, code TEXT, name TEXT, price_vnd INT, billing_cycle TEXT, is_active INT DEFAULT 1,
  person_limit INT DEFAULT 1000, account_limit INT DEFAULT 1000, can_use_ai INT DEFAULT 0, sort_order INT DEFAULT 0);
CREATE TABLE subscriptions (id INTEGER PRIMARY KEY, clan_id INT UNIQUE, plan_id INT, status TEXT, started_at TEXT, expires_at TEXT, cancelled_at TEXT);
CREATE TABLE invitations (id INTEGER PRIMARY KEY, email TEXT, token_hash TEXT UNIQUE, invited_by_account_id INT, clan_id INT, role TEXT DEFAULT 'member',
  generation INT, status TEXT, expires_at TEXT, accepted_at TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE conversations (id INTEGER PRIMARY KEY, account_id INT, title TEXT);
CREATE TABLE messages (id INTEGER PRIMARY KEY, conversation_id INT, sender_type TEXT, content TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
`;

// Như mysql2: Date ghi vào cột DATETIME theo giờ địa phương của tiến trình.
const localSqlTime = (date) => sqlTime(new Date(date.getTime() - date.getTimezoneOffset() * 60000));
const sqlValue = (item) => {
    if (item === undefined) return null;
    if (item instanceof Date) return localSqlTime(item);
    return typeof item === 'boolean' ? Number(item) : item;
};

const sqlTime = (date) => date.toISOString().slice(0, 19).replace('T', ' ');

// Cú pháp MySQL -> SQLite. Phép so giờ dùng Date.now() nên test giữ được đồng hồ bằng t.mock.timers.
const translate = (sql) => sql
    .replace(/\s+/g, ' ').trim()
    .replace(/\bFOR UPDATE\b/g, '')
    .replace(/\bSTRAIGHT_JOIN\b/g, 'JOIN')
    .replace(/\bINSERT IGNORE\b/g, 'INSERT OR IGNORE')
    .replace(/^\((SELECT .+?)\) UNION ALL \((SELECT .+?)\)$/, 'SELECT * FROM ($1) UNION ALL SELECT * FROM ($2)')
    .replace(/\bNOW\(6\)/g, 'NOW()')
    .replace(/DATE_(ADD|SUB)\((.+?), INTERVAL (\d+) HOUR\)/g, (_, kind, time, hours) => `ADD_HOURS(${time}, ${kind === 'ADD' ? '' : '-'}${hours})`)
    .replace(/TIMESTAMPDIFF\(MICROSECOND, /g, 'MICROS_BETWEEN(')
    .replace(/ON DUPLICATE KEY UPDATE (.+)$/, (_, sets) => `ON CONFLICT DO UPDATE SET ${sets.replace(/VALUES\((\w+)\)/g, 'excluded.$1')}`);

// Như mysql2: mảng trong tham số được trải thành danh sách cho IN (?).
function expand(sql, params) {
    const flat = [];
    let index = 0;
    const text = sql.replace(/\?/g, () => {
        const value = params[index++];
        const list = Array.isArray(value) ? value : [value];
        flat.push(...list.map(sqlValue));
        return list.map(() => '?').join(', ');
    });
    return { text, flat };
}

// fail: câu SQL khớp mẫu này thì ném lỗi, để thử nhánh ghi hỏng giữa chừng. dbOffsetHours: múi giờ của NOW() phía DB.
function createSqliteDb({ dbOffsetHours = 0 } = {}) {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec(SCHEMA);
    const clock = (hours) => sqlTime(new Date(Date.now() + hours * 3600000));
    sqlite.function('NOW', () => clock(dbOffsetHours));
    sqlite.function('UTC_TIMESTAMP', () => clock(0));
    sqlite.function('ADD_HOURS', (time, hours) => sqlTime(new Date(Date.parse(`${time.replace(' ', 'T')}Z`) + hours * 3600000)));
    sqlite.function('MICROS_BETWEEN', (from, to) => (Date.parse(`${to.replace(' ', 'T')}Z`) - Date.parse(`${from.replace(' ', 'T')}Z`)) * 1000);
    sqlite.function('DATE_FORMAT', (time, format) => {
        const [Y, m, d, H, i, s] = String(time || '').split(/\D/);
        return time && format.replace(/%([YmdHis])/g, (_, key) => ({ Y, m, d, H, i, s })[key]);
    });
    sqlite.function('FROM_UNIXTIME', (seconds) => sqlTime(new Date(Number(seconds) * 1000)));
    sqlite.function('UNIX_TIMESTAMP', (time) => (time ? Date.parse(`${time.replace(' ', 'T')}Z`) / 1000 : null));
    sqlite.function('JSON_UNQUOTE', (value) => value);

    const state = { sqlite, fail: null, before: null };
    const query = async (sql, params = []) => {
        const plain = translate(sql);
        await state.before?.(plain);
        if (state.fail?.test(plain)) throw Object.assign(new Error('lỗi ghi giả lập'), { code: 'ER_TEST' });
        if (/^SHOW COLUMNS/.test(plain)) {
            return [['visibility', 'scheduled_publish_at', 'receiver_account_id', 'profile_completed'].map((Field) => ({ Field }))];
        }
        // Câu dựng schema và câu UPDATE ... JOIN dọn dữ liệu cũ (SQLite không có): bỏ qua.
        if (/^(CREATE|ALTER|SET TRANSACTION|UPDATE \w+ \w+ INNER JOIN)|INFORMATION_SCHEMA/i.test(plain)) return [[{ present: 1 }]];
        const { text, flat } = expand(plain, params);
        const statement = sqlite.prepare(text);
        if (/^SELECT/i.test(text)) return [statement.all(...flat).map((row) => ({ ...row }))];
        const { changes, lastInsertRowid } = statement.run(...flat);
        return [{ affectedRows: Number(changes), insertId: Number(lastInsertRowid) }];
    };
    db.query = query;
    db.getConnection = async () => ({
        query,
        beginTransaction: async () => sqlite.exec('BEGIN'),
        commit: async () => sqlite.exec('COMMIT'),
        rollback: async () => { try { sqlite.exec('ROLLBACK'); } catch { /* chưa BEGIN */ } },
        release: () => {},
    });

    state.all = (sql, ...params) => sqlite.prepare(sql).all(...params).map((row) => ({ ...row }));
    state.insert = (table, ...rows) => rows.forEach((row) => sqlite
        .prepare(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`)
        .run(...Object.values(row)));
    return state;
}

// Hai họ 3 và 7. Mỗi tài khoản có hồ sơ trùng số với mình cộng 100.
function seedTwoClans(state) {
    state.insert('plans', { id: 1, code: 'FREE', price_vnd: 0, billing_cycle: 'free' });
    state.insert('clans', { id: 3, clan_name: 'Họ Ba' }, { id: 7, clan_name: 'Họ Bảy' });
    const add = (id, clanId, name, roleId = 3) => {
        state.insert('people', { id: id + 100, clan_id: clanId, display_name: name });
        state.insert('accounts', { id, email: `tk${id}@example.test`, person_id: id + 100, role_id: roleId });
        state.insert('account_clans', { account_id: id, clan_id: clanId, person_id: id + 100, status: 'active' });
    };
    add(12, 3, 'Người Mười Hai');
    add(13, 3, 'Người Mười Ba');
    add(20, 3, 'Quản Lý Ba', 2);
    add(70, 7, 'Người Bảy Mươi');
    add(77, 7, 'Quản Lý Bảy', 2);
    return state;
}

// Gọi controller như Express gọi; roleId lấy từ bảng accounts giả như verifyToken.
async function call(state, handler, accountId, { body = {}, params = {}, query = {}, events = [] } = {}) {
    const [account] = state.all('SELECT id, role_id, email, person_id FROM accounts WHERE id = ?', accountId);
    const io = { to: (room) => ({ emit: (event, data) => events.push({ room, event, data }) }) };
    const res = mockRes();
    await handler({ user: account, body, params, query, headers: {}, app: { locals: { io } } }, res);
    return res;
}

module.exports = { createSqliteDb, seedTwoClans, call };
