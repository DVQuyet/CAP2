// Lịch trả kèm tên dòng họ (đặt tên file .ics khi tải về), luôn theo đúng dòng họ của người đang xem.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { createMockDb, mockRes } = require('./helpers.mockDb');

const listEvents = async (clanRows) => {
    const mock = createMockDb((sql) => {
        if (/^SELECT clan_name FROM clans/.test(sql)) return [clanRows];
        if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 4 }]];
        return [[]];
    });
    for (const name of ['calendar.repository', 'calendar.controller']) delete require.cache[require.resolve(`../src/modules/calendar/${name}`)];
    const res = mockRes();
    await require('../src/modules/calendar/calendar.controller')
        .listEvents({ user: { id: 9, role_name: 'member' }, query: { clan_id: '99' }, body: {}, app: { locals: {} } }, res);
    assert.strictEqual(res.statusCode, 200);
    return { body: res.body, params: mock.find(/^SELECT clan_name FROM clans/)[0].params };
};

test('listEvents: tên dòng họ lấy theo dòng họ của thành viên, bỏ qua clan_id tự gửi', async () => {
    const { body, params } = await listEvents([{ clan_name: 'Họ Đinh' }]);
    assert.strictEqual(body.clan_name, 'Họ Đinh');
    assert.deepStrictEqual(params, [4]);
});

test('listEvents: không tìm thấy dòng họ thì tên rỗng, lịch vẫn trả về', async () => {
    const { body } = await listEvents([]);
    assert.strictEqual(body.clan_name, '');
    assert.deepStrictEqual(body.events, []);
});
