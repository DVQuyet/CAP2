const test = require('node:test');
const assert = require('node:assert/strict');
const { dismissDuplicate } = require('../src/modules/genealogy/duplicates.controller');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const db = require('../src/config/db');

function setup(t) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T17:00:00Z') });
    const { query, getConnection } = db;
    const state = seedTwoClans(createSqliteDb());
    t.after(() => {
        Object.assign(db, { query, getConnection });
        state.sqlite.close();
    });
    state.sqlite.exec(`
        CREATE TABLE genealogy_duplicate_dismissals (
            clan_id INTEGER, person_a_id INTEGER, person_b_id INTEGER, account_id INTEGER,
            UNIQUE(clan_id, person_a_id, person_b_id)
        )
    `);
    return state;
}

const dismiss = (state, a, b) => call(state, dismissDuplicate, 20, {
    body: { clan_id: 7, person_a_id: a, person_b_id: b },
});
const saved = state => state.all('SELECT * FROM genealogy_duplicate_dismissals');

test('đảo thứ tự hai người vẫn chỉ lưu một cặp, đúng người quản lý', async (t) => {
    const state = setup(t);
    for (const pair of [[113, '112'], [112, 113]]) {
        const res = await dismiss(state, ...pair);
        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body, { success: true, key: '112-113' });
    }
    assert.deepEqual(saved(state), [{ clan_id: 3, person_a_id: 112, person_b_id: 113, account_id: 20 }]);
});

test('một hoặc cả hai người ngoài họ đều không được ghi', async (t) => {
    const state = setup(t);
    for (const a of [112, 177]) assert.equal((await dismiss(state, a, 170)).statusCode, 404);
    assert.deepEqual(saved(state), []);
});

test('cùng ID khác kiểu, thiếu ID hoặc vượt số nguyên an toàn bị chặn trước truy vấn', async (t) => {
    const state = setup(t);
    state.fail = /./;
    for (const b of ['112', undefined, null, '9007199254740992']) {
        assert.equal((await dismiss(state, 112, b)).statusCode, 400);
    }
});

test('ghi lỗi khác thiếu bảng không báo thành công hay lộ lỗi DB', async (t) => {
    const state = setup(t);
    t.mock.method(console, 'error', () => {});
    state.fail = /^INSERT/;
    const res = await dismiss(state, 112, 113);
    assert.equal(res.statusCode, 500);
    assert.doesNotMatch(res.body.message, /giả lập/);
    assert.deepEqual(saved(state), []);
});
