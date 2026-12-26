// Thông báo quỹ phải dẫn tới trang mà người nhận mở được.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const fund = require('../src/modules/fund/fund.controller');

function setup(handler) {
    return createMockDb((sql, params) => {
        if (/SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/SELECT person_id FROM accounts/.test(sql)) return [[{ person_id: 100 }]];
        if (/FROM people WHERE id/.test(sql)) return [[{ clan_id: 7, display_name: 'Đỗ An' }]];
        return handler(sql, params) || [{ insertId: 30, affectedRows: 1 }];
    });
}

async function call(method, user, body) {
    const events = [];
    const io = { to: (room) => ({ emit: (event, data) => events.push([room, data.link_url]) }) };
    const res = mockRes();
    await fund[method]({ app: { locals: { io } }, params: {}, query: {}, user, body }, res);
    assert.equal(res.body.success, true, JSON.stringify(res.body));
    await new Promise((resolve) => setImmediate(resolve)); // thông báo gửi sau khi đã trả lời
    return events;
}

const links = (mock) => {
    const [{ sql, params }] = mock.find(/^INSERT INTO notifications/);
    const columns = /\(([^)]+)\)/.exec(sql)[1].split(', ');
    const rows = [];
    for (let i = 0; i < params.length; i += columns.length) {
        const row = params.slice(i, i + columns.length);
        rows.push([row[0], row[columns.indexOf('link_url')]]);
    }
    return rows;
};

test('đợt thu mới: thành viên được dẫn tới trang quỹ của mình, quản lý tới trang quản lý quỹ', async () => {
    const mock = setup((sql) => /^SELECT DISTINCT a.id/.test(sql)
        ? [[{ id: 8, role_id: 2 }, { id: 9, role_id: 3 }, { id: 1, role_id: 1 }].map((row) => (/a\.role_id/.test(sql) ? row : { id: row.id }))]
        : null);
    const events = await call('createCampaign', { id: 8, role_id: 2 }, { name: 'Tu sửa nhà thờ', year: 2026 });
    const expected = [[8, '/manager/fund'], [9, '/user/fund'], [1, '/manager/fund']];
    assert.deepEqual(links(mock), expected);
    assert.deepEqual(events, expected.map(([id, link]) => [`account_${id}`, link]));
});

test('báo cáo nộp quỹ: link lưu trong thông báo giống link của tin tức thời', async () => {
    const mock = setup((sql) => (/a\.role_id = 2/.test(sql) ? [[{ id: 8 }]] : /FROM fund_campaigns WHERE id/.test(sql) ? [[{ 1: 1 }]] : null));
    const events = await call('reportPayment', { id: 9, role_id: 3 }, { amount: 1000, campaign_id: 4 });
    assert.deepEqual(links(mock), [[8, '/manager/fund']]);
    assert.deepEqual(events, [['account_8', '/manager/fund']]);
});
