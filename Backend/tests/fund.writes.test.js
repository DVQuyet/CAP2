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

test('khoản đã từ chối không bị lần duyệt thứ hai đổi thành đã thu', async () => {
    let status = 'pending';
    setup((sql, params) => {
        if (!/^UPDATE event_contributions/.test(sql)) return undefined;
        if (/AND status = 'pending'/.test(sql) && status !== 'pending') return [{ affectedRows: 0 }];
        [status] = params;
        return [{ affectedRows: 1 }];
    });
    const first = await call('approvePayment', { user: manager, body: { transaction_id: 1, status: 'rejected' } });
    const second = await call('approvePayment', { user: manager, body: { transaction_id: 1, status: 'approved' } });
    assert.equal(first.statusCode, 200);
    assert.equal(second.statusCode, 404);
    assert.equal(second.body.message, 'Không tìm thấy khoản đóng góp đang chờ duyệt.');
    assert.equal(status, 'rejected');
});

const FUND_COLUMNS = ['recipient_person_id', 'recipient_note', 'paid_to_manager', 'status', 'method', 'evidence_media_id', 'target_goal'];
const expenseDb = (insertId) => setup((sql) => {
    if (/INFORMATION_SCHEMA\.COLUMNS/.test(sql)) return [FUND_COLUMNS.map((COLUMN_NAME) => ({ COLUMN_NAME }))];
    return /^INSERT INTO event_costs/.test(sql) ? [{ insertId }] : [[]];
});

test('khoản chi không ghi ngày: thời điểm tạo gửi dạng FROM_UNIXTIME, không phải Date theo giờ máy Node', async (t) => {
    // 17:30 UTC ngày 30/11 đã là 00:30 ngày 01/12 giờ Việt Nam: cùng một thời điểm dù máy chạy múi giờ nào.
    const now = Date.parse('2026-11-30T17:30:00Z');
    t.mock.timers.enable({ apis: ['Date'], now });
    const mock = expenseDb(5);
    const res = await call('addExpense', { user: manager, body: { amount: 1000, note: 'Mua hoa' } });
    assert.equal(res.body.id, 5);
    const createdAt = mock.find(/^INSERT INTO event_costs/)[0].params[9];
    assert.equal(createdAt instanceof Date, false);
    assert.equal(createdAt.toSqlString(), `FROM_UNIXTIME(${now / 1000})`);
    assert.equal(require('mysql2').format('?', [createdAt]), 'FROM_UNIXTIME(1796059800)');
});

test('khoản chi có ghi ngày: giữ đúng giá trị người dùng gửi', async () => {
    const mock = expenseDb(6);
    await call('addExpense', { user: manager, body: { amount: 1000, note: 'Mua hoa', date: '2026-03-04' } });
    assert.equal(mock.find(/^INSERT INTO event_costs/)[0].params[9], '2026-03-04');
});
