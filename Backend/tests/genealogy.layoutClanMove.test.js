// Lưu vị trí đúng lúc một người bị chuyển sang họ khác: không được ghi tọa độ lên người đã ở họ kia. SQL thật trên SQLite.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');

// moved: những người bị chuyển sang họ 7 sau khi máy chủ đã đọc dòng họ của họ, ngay trước câu ghi vị trí.
function setup(moved) {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec('ALTER TABLE people ADD COLUMN tree_x INT DEFAULT 1; ALTER TABLE people ADD COLUMN tree_y INT DEFAULT 1');
    state.before = (sql) => {
        if (/^UPDATE people SET tree_x/.test(sql)) moved.forEach((id) => state.sqlite.exec(`UPDATE people SET clan_id = 7 WHERE id = ${id}`));
    };
    state.xOf = (id) => state.all('SELECT tree_x FROM people WHERE id = ?', id)[0].tree_x;
    return state;
}
const node = (id) => ({ id, tree_x: 50, tree_y: 60, display_order: 4 });

test('lưu cả bố cục và lưu theo lô: người vừa sang họ khác giữ nguyên vị trí, người còn lại được ghi', async () => {
    for (const [handler, body] of [[tree.saveTreeLayout, { positions: [node(112), node(113)] }], [tree.saveTreeLayoutBatch, { nodes: [node(112), node(113)] }]]) {
        const state = setup([113]);
        const res = await call(state, handler, 20, { body });
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        assert.deepEqual([state.xOf(112), state.xOf(113)], [50, 1]);
    }
    const single = setup([113]);
    await call(single, tree.saveTreeLayout, 20, { body: { positions: [node(113)] } });
    assert.equal(single.xOf(113), 1, 'nhánh ghi một người');
});

test('dời một người: đã sang họ khác thì báo 409 và không ghi; còn trong họ thì ghi', async () => {
    const state = setup([113]);
    const events = [];
    const res = await call(state, tree.updatePersonPosition, 20, { params: { id: 113 }, body: { tree_x: 50, tree_y: 60 }, events });
    assert.equal(res.statusCode, 409, JSON.stringify(res.body));
    assert.equal(state.xOf(113), 1);
    assert.deepEqual(events, []);
    const stay = setup([]);
    assert.equal((await call(stay, tree.updatePersonPosition, 20, { params: { id: 113 }, body: { tree_x: 50, tree_y: 60 } })).statusCode, 200);
    assert.equal(stay.xOf(113), 50);
});

test('lưu cả bố cục cũng khóa dòng người như lưu theo lô', async () => {
    const mock = createMockDb((sql, params) => {
        if (/FROM accounts a/.test(sql)) return [[{ clan_id: 8 }]];
        if (/FROM people WHERE id/.test(sql)) return [[params[0]].flat().map((id) => ({ id, clan_id: 8 }))];
        return [[]];
    });
    await tree.saveTreeLayout({ body: { positions: [node(1), node(2)] }, user: { id: 9, role_id: 2 }, app: { locals: {} } }, mockRes());
    assert.match(mock.find(/FROM people WHERE id/)[0].sql, /FOR UPDATE$/);
});
