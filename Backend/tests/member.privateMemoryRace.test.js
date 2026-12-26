// Hạn mức kỷ niệm riêng tư: kiểm và ghi chung một transaction có khóa dòng tài khoản; bị từ chối thì bỏ tệp vừa tải.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const db = require('../src/config/db');
const memories = require('../src/modules/member/memberMemory.controller');

function setup() {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec(`CREATE TABLE media_files (id INTEGER PRIMARY KEY, owner_account_id INT, clan_id INT, usage_type TEXT DEFAULT 'other',
            original_filename TEXT, file_size_bytes INT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE fund_campaigns (id INTEGER PRIMARY KEY, clan_id INT, qr_code_media_id INT);
        CREATE TABLE event_contributions (id INTEGER PRIMARY KEY, clan_id INT, person_id INT, evidence_media_id INT);
        CREATE TABLE event_costs (id INTEGER PRIMARY KEY, clan_id INT, evidence_media_id INT);`);
    return state;
}
const file = (state, id, row = {}) => state.insert('media_files', { id, owner_account_id: 12, clan_id: 3, file_size_bytes: 1000, ...row });
const privateWithFile = (state, id, row = {}) => {
    file(state, 500 + id);
    state.insert('family_memories', { id, clan_id: 3, author_account_id: 12, author_person_id: 112, title: 'Riêng', visibility: 'private', media_id: 500 + id, ...row });
};
const fill = (state, count) => { for (let id = 1; id <= count; id += 1) privateWithFile(state, id); };
const fileIds = (state) => state.all('SELECT id FROM media_files ORDER BY id').map((row) => row.id);
const createPrivate = (state, mediaId, accountId = 12) => call(state, memories.createFamilyMemory, accountId,
    { body: { title: 'Mới', visibility: 'private', media_id: mediaId } });

// Yêu cầu khác ghi xong đúng lúc yêu cầu này chờ khóa: gài vào lúc transaction bắt đầu.
function whileWaitingForLock(run) {
    const getConnection = db.getConnection;
    const queries = [];
    db.getConnection = async () => {
        const connection = await getConnection();
        return {
            ...connection,
            beginTransaction: async () => { await connection.beginTransaction(); run(); },
            query: (sql, params) => { queries.push(String(sql).replace(/\s+/g, ' ').trim()); return connection.query(sql, params); },
        };
    };
    return queries;
}

test('hai yêu cầu tạo cùng lúc: yêu cầu sau chờ khóa tài khoản rồi mới đếm, không cùng lọt qua hạn mức', async () => {
    const state = setup();
    fill(state, 9);
    file(state, 600, { created_at: '2020-01-01 00:00:00' });
    const queries = whileWaitingForLock(() => privateWithFile(state, 10));
    const res = await createPrivate(state, 600);
    assert.equal(res.statusCode, 409, JSON.stringify(res.body));
    assert.equal(res.body.code, 'PRIVATE_MEMORY_QUOTA');
    assert.equal(state.all("SELECT COUNT(*) AS n FROM family_memories WHERE visibility = 'private'")[0].n, 10);
    const lockAt = queries.findIndex((sql) => /FROM accounts WHERE id = \? FOR UPDATE/.test(sql));
    const countAt = queries.findIndex((sql) => /SELECT COUNT\(\*\) AS files/.test(sql));
    assert.ok(lockAt >= 0 && countAt > lockAt, `khóa tài khoản trước khi đếm: ${queries.join(' | ')}`);
});

test('đổi sang riêng tư cũng kiểm trong transaction có khóa', async () => {
    const state = setup();
    fill(state, 9);
    file(state, 600);
    state.insert('family_memories', { id: 50, clan_id: 3, author_account_id: 12, author_person_id: 112, title: 'Chung', visibility: 'clan', media_id: 600 });
    whileWaitingForLock(() => privateWithFile(state, 10));
    const res = await call(state, memories.updateFamilyMemory, 12, { params: { id: 50 }, body: { visibility: 'private' } });
    assert.equal(res.statusCode, 409, JSON.stringify(res.body));
    assert.equal(state.all('SELECT visibility FROM family_memories WHERE id = 50')[0].visibility, 'clan');
    assert.ok(fileIds(state).includes(600), 'tệp đang gắn vào kỷ niệm thì không xóa');
});

test('còn chỗ thì tạo bình thường; kỷ niệm riêng tư không có tệp không cần khóa', async () => {
    const state = setup();
    fill(state, 9);
    file(state, 600);
    assert.equal((await createPrivate(state, 600)).statusCode, 200);
    const queries = whileWaitingForLock(() => {});
    const res = await call(state, memories.createFamilyMemory, 12, { body: { title: 'Chữ', content: 'x', visibility: 'private' } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.ok(!queries.some((sql) => /FOR UPDATE/.test(sql)));
    assert.ok(fileIds(state).includes(600));
});

test('bị từ chối vì hạn mức: tệp vừa tải của chính người gọi, chưa gắn vào đâu, được xóa khỏi media_files', async () => {
    const state = setup();
    fill(state, 10);
    file(state, 600);
    assert.equal((await createPrivate(state, 600)).statusCode, 409);
    assert.ok(!fileIds(state).includes(600));
    assert.equal(fileIds(state).length, 10, 'tệp của các kỷ niệm đang có vẫn còn');

    file(state, 601);
    const byUrl = await call(state, memories.createFamilyMemory, 12, { body: { title: 'Mới', visibility: 'private', media_url: '/api/media/601' } });
    assert.equal(byUrl.statusCode, 409);
    assert.ok(!fileIds(state).includes(601));
});

test('bị từ chối vì hạn mức nhưng không xóa: tệp của người khác, tệp đang được dùng, tệp tải từ lâu', async () => {
    const state = setup();
    fill(state, 10);
    file(state, 600, { owner_account_id: 13 });
    file(state, 601);
    state.insert('posts', { id: 1, clan_id: 3, author_id: 12, image_media_id: 601, status: 'approved' });
    file(state, 602);
    state.insert('people', { id: 900, clan_id: 3, display_name: 'Ảnh', avatar_url: '/api/media/602' });
    file(state, 603, { created_at: '2020-01-01 00:00:00' });
    for (const id of [600, 601, 602, 603, 505]) assert.equal((await createPrivate(state, id)).statusCode, 409, `tệp ${id}`);
    assert.deepEqual(fileIds(state).filter((id) => id >= 600), [600, 601, 602, 603]);
    assert.equal(fileIds(state).length, 14);
});
