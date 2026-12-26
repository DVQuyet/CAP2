// Xóa dòng họ chỉ xóa tài khoản thuộc riêng dòng họ đó.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const admin = require('../src/modules/admin/admin.controller');

const accounts = [
    { id: 1, role_id: 1, person_clan_id: 3, other_clans: 0 }, // admin có hồ sơ trong họ bị xóa
    { id: 2, role_id: 1, person_clan_id: null, other_clans: 0 }, // admin chỉ được gán vào họ
    { id: 7, role_id: 2, person_clan_id: 3, other_clans: 0 },
    { id: 8, role_id: 3, person_clan_id: 3, other_clans: 0 },
    { id: 9, role_id: 2, person_clan_id: 4, other_clans: 1 }, // quản lý họ khác, được gán thêm vào họ này
    { id: 10, role_id: 2, person_clan_id: null, other_clans: 0 }, // chỉ thuộc họ này, không có hồ sơ người
    { id: 11, role_id: 2, person_clan_id: null, other_clans: 1 },
];

test('không xóa tài khoản admin và tài khoản còn thuộc dòng họ khác; phiên bị xóa mất hiệu lực ngay', async () => {
    const fake = createMockDb((sql) => {
        if (/FROM clans WHERE id/.test(sql)) return [[{ id: 3, clan_name: 'Họ thử' }]];
        if (/^SELECT .* FROM accounts a/.test(sql)) return [accounts];
        return [{ affectedRows: 1 }];
    });
    const disconnected = [];
    const res = mockRes();
    await admin.deleteClan({
        params: { clanId: '3' }, user: { id: 1, role_id: 1 },
        app: { locals: { disconnectAccount: (id) => disconnected.push([id, fake.calls.at(-1).sql]) } },
    }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(fake.find(/^DELETE FROM accounts/)[0].params, [7, 8, 10]);
    assert.equal(res.body.deleted_account_count, 3);
    // Người ở lại chỉ mất liên kết với dòng họ này.
    assert.deepEqual(fake.find(/^DELETE FROM account_clans WHERE clan_id = \?/)[0].params, [3]);
    assert.deepEqual(disconnected, [[7, 'COMMIT'], [8, 'COMMIT'], [10, 'COMMIT']]);
});
