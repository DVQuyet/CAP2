process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { getClanTree } = require('../src/modules/admin/adminClan.controller');
const { getTreeRevision: askRevision } = require('../src/modules/genealogy/treeRevision.controller');
const { getTreeRevision, bumpTreeRevision } = require('../src/modules/genealogy/treeRevision');

// Như treeRevision.test.js: tài khoản thuộc họ 4, họ 9 đã được sửa riêng.
const admin = { id: 1, role_name: 'admin' };
function mockClans() {
    bumpTreeRevision(9);
    return createMockDb((sql, params) => {
        if (/FROM accounts a/.test(sql)) return [[{ clan_id: 4 }]];
        if (/FROM clans ORDER BY/.test(sql)) return [[{ id: 4 }]];
        if (/FROM clans WHERE id =/.test(sql) && params[0] === 9) return [[{ id: 9 }]];
        return [[]];
    });
}

async function queryRevision(user, query) {
    const res = mockRes();
    await askRevision({ user, query, params: {} }, res);
    return res;
}

test('admin tải cây nhận revision của họ đang xem và không làm tăng số', async () => {
    mockClans();
    const before = getTreeRevision(9);
    const res = mockRes();
    await getClanTree({ user: admin, params: { clanId: '9' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.clan.id, 9);
    assert.deepEqual(res.body.treeMembers, []);
    assert.equal(res.body.revision, before);
    assert.equal(getTreeRevision(9), before);
});

test('admin hỏi số theo clan_id, bỏ trống tham số thì dùng họ mặc định', async () => {
    mockClans();
    for (const [query, id] of [[{ clan_id: '9' }, 9], [{}, 4]]) {
        const res = await queryRevision(admin, query);
        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body, { success: true, clan_id: id, revision: getTreeRevision(id) });
        assert.equal(res.headers['Cache-Control'], 'no-store');
    }
});

test('admin hỏi họ không tồn tại nhận 404, không có revision', async () => {
    mockClans();
    const res = await queryRevision(admin, { clan_id: '8' });
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.revision, undefined);
});

for (const role_name of ['manager', 'member']) {
    test(`${role_name} luôn nhận số của họ mình dù clan_id thuộc họ khác hoặc sai định dạng`, async () => {
        const mock = mockClans();
        for (const clan_id of ['9', 'abc']) {
            const res = await queryRevision({ id: 21, role_name }, { clan_id });
            assert.equal(res.statusCode, 200);
            assert.deepEqual(res.body, { success: true, clan_id: 4, revision: getTreeRevision(4) });
            assert.notEqual(res.body.revision, getTreeRevision(9));
        }
        assert.equal(mock.find(/FROM clans/).length, 0);
    });
}

test('admin gửi clan_id không phải số nguyên dương nhận 400 trước khi truy vấn', async () => {
    const mock = mockClans();
    for (const clan_id of ['abc', '', '0', '-1', '1.5', '1e2', '9007199254740993', ['9', '4']]) {
        const res = await queryRevision(admin, { clan_id });
        assert.equal(res.statusCode, 400, JSON.stringify(clan_id));
        assert.deepEqual(res.body, { success: false, message: 'clan_id không hợp lệ' });
    }
    assert.equal(mock.calls.length, 0);
});
