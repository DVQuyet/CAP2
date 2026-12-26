// Sau khi ghi cây: trợ lý phải đọc phiên bản mới ngay, và mọi dòng họ có cây thay đổi đều được báo.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { getGraphVersion, forgetGraphVersion } = require('../src/modules/chatbot/graphVersion');
const { emitTreeUpdated } = require('../src/socket/treeRealtime');
const tree = require('../src/modules/genealogy/tree.controller');

test('phiên bản đồ thị nhớ tạm bị bỏ ngay khi cây đổi, kể cả khi không có socket', async () => {
    forgetGraphVersion();
    let version = 10;
    createMockDb(() => [[{ graph_version: version }]]);
    assert.equal(await getGraphVersion(3), 10);
    version = 11;
    assert.equal(await getGraphVersion(3), 10);
    emitTreeUpdated({ app: { locals: {} } }, '3', { action: 'person_updated' });
    assert.equal(await getGraphVersion(3), 11);
});

test('admin chuyển người sang dòng họ khác từ form sửa: báo cả cây cũ lẫn cây mới', async () => {
    const person = { id: 5, clan_id: 3, display_name: 'Đinh An', first_name: 'An', gender: 1, generation: 1, is_living: 1 };
    createMockDb((sql, params) => {
        if (/FROM clans WHERE id/.test(sql)) return [[{ id: params[0] }]];
        if (/father_id = \? OR mother_id = \?/.test(sql)) return [[]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, account_limit: 10 }]];
        if (/FROM people/.test(sql)) return [[person]];
        return [[]];
    });
    const rooms = [];
    const io = { to: (room) => ({ emit: () => rooms.push(room) }) };
    const res = mockRes();
    await tree.updateTreePerson({
        params: { id: '5' }, body: { clan_id: 4 }, query: {}, headers: {},
        user: { id: 1, role_id: 1 }, app: { locals: { io } },
    }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(rooms.sort(), ['clan_3', 'clan_4']);
});
