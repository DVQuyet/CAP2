// Duyệt tài khoản: giữ đúng vai trò của người đang chờ, đếm giới hạn gói trong khóa dòng họ.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const moderation = require('../src/modules/manager/moderation.controller');

const pending = { account_id: 8, id: 8, person_id: 11, clan_id: 7, role_id: 3, status: 'pending' };

function fixture(target) {
    return createMockDb((sql) => {
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', account_limit: 10 }]];
        if (/FROM clans/.test(sql)) return [[{ id: 7 }]];
        if (/FROM accounts/.test(sql)) return [[{ ...target }]];
        if (/^(UPDATE|INSERT)/.test(sql)) return [{ affectedRows: 1, insertId: 1 }];
        return [[]];
    });
}

async function approve(user) {
    const res = mockRes();
    await moderation.approveUser({ user, params: { id: '8' }, body: {}, app: { locals: {} } }, res);
    return res;
}

test('admin duyệt một quản lý đang chờ: tài khoản vẫn là quản lý', async () => {
    const mock = fixture({ ...pending, role_id: 2 });
    const res = await approve({ id: 1, role_id: 1 });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const [update] = mock.find(/^UPDATE accounts/);
    assert.doesNotMatch(update.sql, /SET .*role_id.* WHERE/);
    assert.deepEqual(update.params.map(Number), [8, 2]);
});
