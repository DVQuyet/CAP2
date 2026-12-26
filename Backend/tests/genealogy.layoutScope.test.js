// Lưu bố cục: đã xác định dòng họ thì chỉ người của dòng họ đó được đổi vị trí, kể cả khi người gọi là admin
// (giao diện admin mở cây họ A mà gửi lẫn ID họ B thì trước đây vị trí ở họ B bị ghi đè).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');

const people = [{ id: 5, clan_id: 3 }, { id: 6, clan_id: 4 }];
const database = () => createMockDb((sql, params) => {
    if (/FROM clans WHERE id/.test(sql)) return [[{ id: params[0] }]];
    if (/FROM people WHERE id/.test(sql)) return [people.filter((row) => params.flat().includes(row.id))];
    return [[]];
});
const node = (id) => ({ id, person_id: id, tree_x: 40, tree_y: 60, display_order: 0 });
const call = async (handler, body) => {
    const res = mockRes();
    await handler({ params: {}, body, query: {}, headers: {}, user: { id: 1, role_id: 1, role_name: 'admin' }, app: { locals: {} } }, res);
    return res;
};

test('PATCH people/layout của admin: bỏ qua người ngoài dòng họ đang mở', async () => {
    const fake = database();
    const res = await call(tree.saveTreeLayout, { clan_id: 3, positions: [node(5), node(6)] });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.updated, 1);
    assert.deepEqual(fake.find(/^UPDATE people/).map((call) => call.params.at(-1)), [5]);
});

test('tree/layout/batch của admin: có người ngoài dòng họ thì từ chối cả lô', async () => {
    const fake = database();
    const res = await call(tree.saveTreeLayoutBatch, { clan_id: 3, nodes: [node(5), node(6)] });
    assert.equal(res.statusCode, 403, JSON.stringify(res.body));
    assert.equal(fake.find(/^UPDATE people/).length, 0);
});
