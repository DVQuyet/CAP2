const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { buildGenerationEditScope, readTreeEditKeyFromRequest } = require('../src/shared/utils/treeEditPermissions');

test('khóa ở header ưu tiên hơn body, bỏ khóa trắng hoặc sai kiểu', () => {
    const body = { tree_edit_key: ' body ' };
    assert.equal(readTreeEditKeyFromRequest({ headers: { 'x-tree-edit-key': ' header ' }, body }), 'header');
    assert.equal(readTreeEditKeyFromRequest({ headers: { 'x-tree-edit-key': ' ' }, body }), 'body');
    assert.equal(readTreeEditKeyFromRequest({ body: { tree_edit_key: ['key'] } }), '');
});

test('đời đầu chỉ mở hai đời dương trong cùng dòng họ', async () => {
    const db = createMockDb(async (sql, params) => {
        if (params.length === 2) return [[{ id: 2, generation: '1' }]];
        return [[{ id: '2' }, { id: 5 }, { id: '5' }]];
    });
    assert.deepEqual(await buildGenerationEditScope(2, 9), {
        allowedNodeIds: [2, 5], memberGeneration: 1, allowedGenerations: [1, 2],
    });
    // Hai câu đầu xác định đời và người trong hai đời đó; các câu sau nạp quan hệ của đúng dòng họ này để lọc người bị ẩn.
    const params = db.calls.map((call) => call.params);
    assert.deepEqual(params.slice(0, 2), [[2, 9], [9, 1, 2]]);
    assert.ok(params.slice(2).every((list) => list.length === 1 && list[0] === 9));
});

test('thiếu đời chỉ giữ quyền trên chính mình, không truy vấn thêm', async () => {
    const db = createMockDb(async () => [[{ id: 2, generation: null }]]);
    assert.deepEqual(await buildGenerationEditScope('2', 9), {
        allowedNodeIds: [2], memberGeneration: null, allowedGenerations: [],
    });
    assert.equal(db.calls.length, 1);
});
