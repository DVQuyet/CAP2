// Hai người sửa hai trường khác nhau của cùng một người cùng lúc: không ai ghi đè phần của người kia.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const tree = require('../src/modules/genealogy/tree.controller');

const edit = (state, body) => call(state, tree.updateTreePerson, 20, { params: { id: '112' }, body });

// Người thứ hai lưu xong đúng lúc yêu cầu thứ nhất vừa mở transaction.
function otherSavesFirst(state, sql) {
    state.before = (text) => {
        if (!/^SET TRANSACTION/.test(text)) return;
        state.before = null;
        state.sqlite.exec(sql);
    };
}

test('sửa ghi chú không xóa quê quán người khác vừa lưu', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec("UPDATE people SET hometown = 'Huế' WHERE id = 112");
    otherSavesFirst(state, "UPDATE people SET hometown = 'Đà Nẵng', phone = '0900000000' WHERE id = 112");
    const res = await edit(state, { note: 'Trưởng chi' });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const [saved] = state.all('SELECT hometown, phone, note FROM people WHERE id = 112');
    assert.deepEqual(saved, { hometown: 'Đà Nẵng', phone: '0900000000', note: 'Trưởng chi' });
});

test('xóa khỏi cây: bản lưu trữ chứa thay đổi vừa lưu, người vừa thành quản lý thì không xóa được', async () => {
    const remove = (state) => call(state, tree.deleteTreePerson, 20, { params: { id: '112' } });
    const state = seedTwoClans(createSqliteDb());
    otherSavesFirst(state, "UPDATE people SET hometown = 'Đà Nẵng' WHERE id = 112");
    assert.equal((await remove(state)).statusCode, 200);
    assert.equal(JSON.parse(state.all('SELECT person_json FROM archived_members')[0].person_json).hometown, 'Đà Nẵng');

    const promoted = seedTwoClans(createSqliteDb());
    otherSavesFirst(promoted, 'UPDATE accounts SET role_id = 2 WHERE id = 12');
    assert.equal((await remove(promoted)).statusCode, 403);
    assert.equal(promoted.all('SELECT id FROM archived_members').length, 0);
});

test('hồ sơ được đọc có khóa, sau khi khóa dòng họ', async () => {
    const state = seedTwoClans(createSqliteDb());
    const order = [];
    const db = require('../src/config/db');
    const { getConnection } = db;
    db.getConnection = async () => {
        const conn = await getConnection();
        return { ...conn, query: (sql, params) => { order.push(sql.replace(/\s+/g, ' ')); return conn.query(sql, params); } };
    };
    assert.equal((await edit(state, { note: 'x' })).statusCode, 200);
    const at = (re) => order.findIndex((sql) => re.test(sql));
    assert.ok(at(/FROM clans WHERE id = \? .*FOR UPDATE/) >= 0);
    assert.ok(at(/FROM clans WHERE id = \? .*FOR UPDATE/) < at(/^SELECT clan_id, display_name.* FROM people WHERE id = \? .*FOR UPDATE/));
});
