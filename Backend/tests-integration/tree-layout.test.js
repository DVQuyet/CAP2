// Lưu bố cục cây theo lô (CASE + IN) trên DB thật: đúng tọa độ từng người, không chạm người ngoài dòng họ.
const test = require('node:test');
const assert = require('assert');
const { db, createTempClan, createTempAccount, cleanupAll } = require('./helpers/fixtures');
const { callController, seedPeople } = require('./helpers/controller');
const tree = require('../src/modules/genealogy/tree.controller');

const MISSING = 2000000000;
let clanId, otherClan, manager, admin, ids, foreign;

const position = async (id) => {
    const [[row]] = await db.query('SELECT tree_x, tree_y, display_order FROM people WHERE id = ?', [id]);
    return [row.tree_x, row.tree_y, row.display_order];
};
const settings = async (clan) => {
    const [[row]] = await db.query('SELECT line_routes, card_sizes FROM tree_layout_settings WHERE clan_id = ?', [clan]);
    const read = (value) => (typeof value === 'string' ? JSON.parse(value) : value);
    return row && { line_routes: read(row.line_routes), card_sizes: read(row.card_sizes) };
};
// Phản hồi lưu phải kèm đúng hai số phiên bản đã gửi qua socket cho lần ghi đó, ngoài ra không thừa trường nào.
const assertSavedReply = ({ body, events }, expected) => {
    assert.strictEqual(events.length, 1);
    const { revision, previous_revision } = events[0].data;
    assert.ok(Number(revision) > Number(previous_revision), `${previous_revision} -> ${revision}`);
    assert.deepStrictEqual(body, { ...expected, revision, previous_revision });
};

test.before(async () => {
    clanId = await createTempClan('SOAT-CXBE-A');
    otherClan = await createTempClan('SOAT-CXBE-B');
    manager = { id: (await createTempAccount({ role: 'manager', clanId })).id, role_id: 2 };
    admin = { id: (await createTempAccount({ role: 'admin', clanId })).id, role_id: 1 };
    const names = Array.from({ length: 450 }, (_, i) => ({ name: `n${i}` }));
    const byName = await seedPeople(db, clanId, names);
    ids = names.map(({ name }) => byName[name]);
    foreign = (await seedPeople(db, otherClan, [{ name: 'ngoài họ' }]))['ngoài họ'];
});
test.after(async () => {
    await cleanupAll();
    await db.end();
});

test('lưu batch 450 người (hai lô): mỗi người đúng tọa độ, giữ display_order, gộp cài đặt cũ', async () => {
    const nodes = ids.map((id, i) => ({ person_id: id, tree_x: i * 7, tree_y: -i }));
    const first = await callController(tree.saveTreeLayoutBatch, {
        user: manager, body: { nodes, line_routes: { a: { x: 1 } }, card_sizes: { 7: { w: 1 } }, tree_style: { s: 1 } },
    });
    assert.strictEqual(first.status, 200, JSON.stringify(first.body));
    assert.strictEqual(first.body.updated, 450);
    const [rows] = await db.query('SELECT id, tree_x, tree_y, display_order FROM people WHERE id IN (?)', [ids]);
    const saved = new Map(rows.map((row) => [row.id, row]));
    ids.forEach((id, i) => {
        const { tree_x, tree_y, display_order } = saved.get(id);
        assert.deepStrictEqual([tree_x, tree_y, display_order], [i * 7, 0 - i, 3]);
    });

    await callController(tree.saveTreeLayoutBatch, { user: manager, body: { line_routes: { a: { y: 2 } }, card_sizes: { 8: 2 } } });
    assert.deepStrictEqual(await settings(clanId), { line_routes: { a: { x: 1, y: 2 } }, card_sizes: { 7: { w: 1 }, 8: 2 } });
});

test('batch có người ngoài họ hoặc không tồn tại: báo lỗi của người đầu tiên và không ghi gì', async () => {
    const before = await position(ids[1]);
    for (const [bad, status] of [[[foreign, MISSING], 403], [[MISSING, foreign], 404]]) {
        const nodes = [ids[1], ...bad].map((id) => ({ id, tree_x: 777, tree_y: 777 }));
        const result = await callController(tree.saveTreeLayoutBatch, { user: manager, body: { nodes, line_routes: { a: { x: 9 } } } });
        assert.strictEqual(result.status, status);
        assert.deepStrictEqual(result.events, []);
    }
    assert.deepStrictEqual(await position(ids[1]), before);
    assert.deepStrictEqual(await position(foreign), [1, 2, 3]);
    assert.strictEqual((await settings(clanId)).line_routes.a.x, 1);
});

test('batch rỗng không sinh câu SQL hỏng', async () => {
    for (const body of [{}, { nodes: [] }, { nodes: [], tree_style: { s: 2 } }]) {
        const result = await callController(tree.saveTreeLayoutBatch, { user: manager, body });
        assert.strictEqual(result.status, 200, JSON.stringify(result.body));
        assert.strictEqual(result.body.updated, 0);
    }
});

test('lưu bố cục đầy đủ: bỏ qua người lạ, id lặp lấy tọa độ cuối, ghi cả display_order', async () => {
    const people = [
        ...ids.map((id, i) => ({ id, tree_x: i, tree_y: i + 1, display_order: i % 9 })),
        { id: foreign, tree_x: 5 }, { id: MISSING }, { id: 0 }, { id: 'x' },
        { person_id: String(ids[3]), tree_x: -9, tree_y: 8, display_order: 4 },
    ];
    const result = await callController(tree.saveTreeLayout, { user: manager, body: { people, card_sizes: { 9: 9 } } });
    assertSavedReply(result, { success: true, updated: 451, layout_saved: true });
    const [rows] = await db.query('SELECT id, tree_x, tree_y, display_order FROM people WHERE id IN (?)', [ids]);
    const saved = new Map(rows.map((row) => [row.id, [row.tree_x, row.tree_y, row.display_order]]));
    ids.forEach((id, i) => assert.deepStrictEqual(saved.get(id), i === 3 ? [-9, 8, 4] : [i, i + 1, i % 9]));
    assert.deepStrictEqual(await position(foreign), [1, 2, 3]);
    assert.deepStrictEqual((await settings(clanId)).card_sizes, { 9: 9 });

    const onlyForeign = await callController(tree.saveTreeLayout, { user: manager, body: { people: [{ id: foreign, tree_x: 5 }] } });
    assertSavedReply(onlyForeign, { success: true, updated: 0, layout_saved: false });
});

test('dời một người: phát sự kiện đúng dòng họ, chỉ đổi thứ tự khi được gửi; manager không dời người họ khác', async () => {
    const move = (id, body, user = manager) => callController(tree.updatePersonPosition, { user, params: { id: String(id) }, body });
    assert.strictEqual((await move(ids[5], { tree_x: 11, tree_y: 12 })).status, 200);
    assert.deepStrictEqual(await position(ids[5]), [11, 12, 5]);
    await move(ids[5], { tree_x: 1, tree_y: 2, display_order: 8 });
    assert.deepStrictEqual(await position(ids[5]), [1, 2, 8]);
    assert.strictEqual((await move(foreign, { tree_x: 99 })).status, 403);
    const byAdmin = await move(foreign, { tree_x: 1, tree_y: 2 }, admin);
    assert.strictEqual(byAdmin.status, 200);
    assert.strictEqual(Number(byAdmin.events[0].data.clan_id ?? otherClan), otherClan);
});
