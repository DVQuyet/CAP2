// Cấp khóa sửa cây cho nhiều người: hỏng ở một người thì không ai được cấp và không ai mất khóa cũ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const manager = require('../src/modules/manager/member.controller');

function fixture(failFor) {
    return createMockDb((sql, params) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[{ COLUMN_NAME: 'raw_key' }]];
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM accounts a INNER JOIN people p/.test(sql)) {
            return [params.map((id) => ({ account_id: id, person_id: id + 10, clan_id: 7, role_id: 3, status: 'active', display_name: 'An' }))];
        }
        if (/^INSERT INTO member_tree_edit_keys/.test(sql) && params[0] === failFor) throw new Error('mất kết nối');
        return [[]];
    });
}

async function issue() {
    const res = mockRes();
    await manager.createTemporaryTreeEditKey({ user: { id: 4, role_id: 2 }, body: { member_account_ids: [8, 9] } }, res);
    return res;
}

test('lỗi khi cấp cho người thứ hai thì hoàn tác cả khóa của người thứ nhất', async (t) => {
    t.mock.method(console, 'error', () => {});
    const mock = fixture(9);
    assert.equal((await issue()).statusCode, 500);
    const steps = mock.find(/^(BEGIN|COMMIT|ROLLBACK|DELETE|INSERT)/).map((call) => call.sql.split(' ')[0]);
    assert.deepEqual(steps, ['BEGIN', 'DELETE', 'INSERT', 'DELETE', 'INSERT', 'ROLLBACK']);
});

test('cấp đủ cho mọi người trong một transaction', async () => {
    const mock = fixture();
    const res = await issue();
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.created_count, 2);
    assert.equal(mock.find(/^BEGIN$/).length, 1);
    assert.equal(mock.find(/^COMMIT$/).length, 1);
});
