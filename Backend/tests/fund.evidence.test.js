// Danh sách giao dịch quỹ phải kèm mã ảnh minh chứng để quản lý duyệt; thành viên chỉ nhận ảnh của khoản mình nộp.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const db = require('../src/config/db');
const { getTransactions } = require('../src/modules/fund/fund.controller');

function setup() {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec(`
        CREATE TABLE IF NOT EXISTS fund_campaigns (id INTEGER PRIMARY KEY, clan_id INT, name TEXT);
        CREATE TABLE IF NOT EXISTS event_contributions (id INTEGER PRIMARY KEY, clan_id INT, campaign_id INT, person_id INT, amount INT,
            contribution_date TEXT, note TEXT, method TEXT, status TEXT, evidence_media_id INT, manager_note TEXT);
        CREATE TABLE IF NOT EXISTS event_costs (id INTEGER PRIMARY KEY, clan_id INT, campaign_id INT, recipient_person_id INT, item_name TEXT,
            amount INT, created_at TEXT, method TEXT, status TEXT, recipient_note TEXT, paid_to_manager INT, evidence_media_id INT);
        INSERT INTO event_contributions VALUES (1, 3, NULL, 112, 10, '2026-12-01', 'của An', 'Chuyển khoản', 'pending', 901, NULL),
            (2, 3, NULL, 113, 20, '2026-12-02', 'của Bình', 'Chuyển khoản', 'approved', 902, 'Đã kiểm tra');
        INSERT INTO event_costs VALUES (3, 3, NULL, NULL, 'Mua hoa', 5, '2026-12-03', 'Tiền mặt', 'approved', NULL, 0, 903);
    `);
    const columns = ['recipient_person_id', 'recipient_note', 'paid_to_manager', 'status', 'method', 'evidence_media_id', 'target_goal'];
    const query = db.query;
    db.query = async (sql, params) => (/INFORMATION_SCHEMA\.COLUMNS/.test(sql) ? [columns.map((name) => ({ COLUMN_NAME: name }))] : query(sql, params));
    return state;
}

const evidence = async (accountId) => {
    const res = await call(setup(), getTransactions, accountId);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    return Object.fromEntries(res.body.transactions.map((row) => [row.note, [row.evidence_media_id ?? null, row.manager_note]]));
};

test('quản lý nhận mã ảnh của mọi khoản và ghi chú quản lý của khoản thu', async () => {
    assert.deepEqual(await evidence(20), { 'Mua hoa': [903, undefined], 'của Bình': [902, 'Đã kiểm tra'], 'của An': [901, null] });
});

test('thành viên chỉ nhận mã ảnh của khoản mình nộp và không nhận ghi chú quản lý', async () => {
    assert.deepEqual(await evidence(12), { 'Mua hoa': [null, undefined], 'của Bình': [null, undefined], 'của An': [901, undefined] });
});
