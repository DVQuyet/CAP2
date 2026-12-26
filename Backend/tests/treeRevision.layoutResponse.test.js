// Phản hồi lưu bố cục trả kèm revision và previous_revision, đúng bằng hai số gửi qua socket cho lần ghi đó.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');
const { announceTreeChange } = require('../src/modules/genealogy/treeChange');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');

function fixture(body, params = {}) {
    const events = [];
    const io = { to: () => ({ emit: (event, data) => events.push(data) }) };
    createMockDb((sql, values) => {
        if (sql.includes('FROM accounts a')) return [[{ clan_id: 8 }]];
        if (sql.includes('FROM people WHERE id')) return [[values[0]].flat().map(id => ({ id, clan_id: 8 }))];
        if (sql.includes('FROM people p')) return [[{ id: 1, clan_id: 8 }]];
        if (sql.startsWith('SELECT line_routes')) return [[{ line_routes: '{}', card_sizes: '{}' }]];
    });
    return { req: { body, params, user: { id: 77, role_id: 2 }, app: { locals: { io } } }, res: mockRes(), events };
}

function assertMatchesSocket(res, events, before) {
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.previous_revision, before);
    assert.equal(res.body.revision, getTreeRevision(8));
    assert.notEqual(res.body.revision, before);
    assert.equal(events.at(-1).revision, res.body.revision);
    assert.equal(events.at(-1).previous_revision, res.body.previous_revision);
}

test('announceTreeChange trả số trước và sau của đúng lần ghi, kể cả khi chưa có socket', (t) => {
    t.mock.method(console, 'warn', () => {});
    const before = getTreeRevision(21);
    const first = announceTreeChange({ app: { locals: {} } }, 21, { action: 'x' });
    assert.equal(first.previous_revision, before);
    assert.equal(first.revision, getTreeRevision(21));
    const second = announceTreeChange({ app: { locals: {} } }, 21, { action: 'x' });
    assert.equal(second.previous_revision, first.revision);
    assert.ok(Number(second.revision) > Number(first.revision));
});

test('lưu bố cục đầy đủ: phản hồi có revision và previous_revision', async () => {
    const { req, res, events } = fixture({ people: [{ id: 1, tree_x: 4, tree_y: 5 }] });
    const before = getTreeRevision(8);
    await tree.saveTreeLayout(req, res);
    assertMatchesSocket(res, events, before);
});

test('lưu bố cục theo lô: phản hồi có revision và previous_revision', async () => {
    const { req, res, events } = fixture({ nodes: [{ person_id: 1, tree_x: 4, tree_y: 5 }] });
    const before = getTreeRevision(8);
    await tree.saveTreeLayoutBatch(req, res);
    assertMatchesSocket(res, events, before);
});

test('không có gì để lưu thì không tăng số và phản hồi không kèm số', async () => {
    const { req, res, events } = fixture({ people: [] });
    const before = getTreeRevision(8);
    await tree.saveTreeLayout(req, res);
    assert.equal(getTreeRevision(8), before);
    assert.equal(res.body.revision, undefined);
    assert.equal(events.length, 0);
});
