const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/config/db');
const { clearNamespace } = require('../src/platform/cache');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { showClanStats } = require('../src/modules/genealogy/clanStats.controller');
const repository = require('../src/modules/genealogy/clanStats.repository');

function setup(t) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-20T16:59:45Z') });
    const { query, getConnection } = db;
    clearNamespace('genealogy.clanStats');
    t.after(() => {
        Object.assign(db, { query, getConnection });
        clearNamespace('genealogy.clanStats');
    });
    const state = {
        clan: 3, people: [{ id: 12 }, { id: 13 }], children: [], families: [], fail: false,
    };
    state.mock = createMockDb((sql, params) => {
        if (sql.startsWith('SELECT p.clan_id FROM accounts')) return [[{ clan_id: state.clan }]];
        if (sql.includes('FROM people p LEFT JOIN accounts a')) return [state.people];
        if (sql.includes('FROM families WHERE')) return [state.families];
        if (sql.includes('JOIN children c')) {
            if (state.fail) throw new Error('internal detail');
            return [state.children];
        }
        if (sql.startsWith('SELECT clan_name')) return [[{ clan_name: 'Họ ' + params[0] }]];
        return [[]];
    });
    state.ask = async () => {
        const res = mockRes();
        await showClanStats({ user: { id: 12, role_id: 3 }, query: { clan_id: 7 } }, res);
        return res;
    };
    return state;
}

test('một hồ sơ có hai dòng JOIN với kiểu ID khác nhau chỉ được đếm một lần', async t => {
    const state = setup(t);
    state.people.push({ id: '12' });
    assert.deepEqual((await repository.findPeople(3)).map(p => Number(p.id)), [12, 13]);
    assert.equal((await state.ask()).body.stats.summary.total, 2);
});

test('ngay mốc 30 giây phải đọc lại số người, lần xem gần hạn không gia hạn cache', async t => {
    const state = setup(t);
    assert.equal((await state.ask()).body.stats.summary.total, 2);
    state.people.push({ id: 14 });
    t.mock.timers.tick(29999);
    assert.equal((await state.ask()).body.stats.summary.total, 2);
    t.mock.timers.tick(1);
    assert.equal((await state.ask()).body.stats.summary.total, 3);
    assert.equal(state.mock.find(/FROM people p LEFT JOIN accounts a/).length, 2);
});

test('tài khoản đổi họ khi cache còn hạn phải lấy số liệu họ mới', async t => {
    const state = setup(t);
    assert.equal((await state.ask()).body.clan.id, 3);
    state.clan = 7;
    state.people = [];
    const res = await state.ask();
    assert.deepEqual(res.body.clan, { id: 7, name: 'Họ 7' });
    assert.equal(res.body.stats.summary.total, 0);
    assert.deepEqual(state.mock.find(/FROM people p LEFT JOIN accounts a/).map(c => c.params), [[3], [7]]);
});

test('lỗi đọc liên kết ẩn không lưu số liệu chưa lọc, lần sau trả đúng người được thấy', async t => {
    const state = setup(t);
    t.mock.method(console, 'error', () => {});
    state.families = [{ id: 5, father_id: 12, mother_id: 13, visibility: 'managers' }];
    state.fail = true;
    const failed = await state.ask();
    assert.equal(failed.statusCode, 500);
    assert.deepEqual(failed.body, { success: false, message: 'Không tải được thống kê dòng họ' });
    state.fail = false;
    assert.equal((await state.ask()).body.stats.summary.total, 1);
    assert.equal(state.mock.find(/JOIN children c/).length, 2);
});
