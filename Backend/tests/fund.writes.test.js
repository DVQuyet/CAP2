process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const fund = require('../src/modules/fund/fund.controller');

const manager = { id: 8, role_id: 2 };
const member = { id: 9, role_id: 3 };

function setup(handler) {
    return createMockDb((sql, params) => {
        if (/SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/SELECT person_id FROM accounts/.test(sql)) return [[{ person_id: 100 }]];
        if (/FROM people WHERE id/.test(sql)) return [[{ clan_id: 7, display_name: 'Thành viên' }]];
        return handler(sql, params);
    });
}

async function call(method, req) {
    const res = mockRes();
    await fund[method]({ app: { locals: {} }, params: {}, ...req }, res);
    return res;
}

test('cập nhật đợt thu không có trong họ trả 404 thay vì báo đã cập nhật', async () => {
    const mock = setup(() => [{ affectedRows: 0 }]);
    const res = await call('updateCampaign', { user: manager, params: { id: '999' }, body: { name: 'Quỹ' } });
    const [write] = mock.find(/^UPDATE fund_campaigns/);
    assert.match(write.sql, /WHERE id = \? AND clan_id = \?/);
    assert.deepEqual(write.params.slice(-2), ['999', 7]);
    assert.equal(res.statusCode, 404);
    assert.deepEqual(res.body, { success: false, message: 'Campaign not found' });
});

test('khoản thu, chi và báo nộp quỹ từ chối số âm, 0 và chữ', async () => {
    const mock = setup(() => [[]]);
    for (const method of ['addIncome', 'addExpense', 'reportPayment']) {
        for (const amount of [-1, 0, 'hai', null]) {
            const res = await call(method, { user: manager, body: { amount } });
            assert.equal(res.statusCode, 400);
        }
    }
    assert.equal(mock.find(/^INSERT/).length, 0);
});

test('báo nộp quỹ đã ghi mà lỗi gửi thông báo thì vẫn thành công', async (t) => {
    const log = t.mock.method(console, 'error', () => {});
    const mock = setup((sql) => {
        if (/INSERT INTO event_contributions/.test(sql)) return [{ insertId: 1 }];
        if (/SELECT a.id FROM accounts/.test(sql)) return [[{ id: manager.id }]];
        if (/INSERT INTO notifications/.test(sql)) throw new Error('database unavailable');
    });
    const res = await call('reportPayment', { user: member, body: { amount: 1000 } });
    assert.equal(mock.find(/INSERT INTO event_contributions/).length, 1);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(log.mock.callCount(), 1);
});
