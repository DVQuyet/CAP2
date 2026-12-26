// Ngày người dùng gửi: phải có thật; khoảng xem lịch có giới hạn.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');

const setup = () => createMockDb((sql) => {
    if (/^SHOW COLUMNS/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
    if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 4 }]];
    if (/^INSERT INTO calendar_events/.test(sql)) return [{ insertId: 5 }];
    if (/^SELECT \* FROM calendar_events WHERE id/.test(sql)) return [[{ id: 5, clan_id: 4, creator_account_id: 9, title: 'A', event_date: '2099-01-01', visibility: 'personal' }]];
    return [[]];
});
const call = async (method, { body = {}, query = {} } = {}) => {
    const mock = setup();
    const res = mockRes();
    await calendar[method]({ user: { id: 9, role_id: 3 }, params: { id: '5' }, body, query, app: { locals: {} } }, res);
    return { res, writes: mock.find(/^(INSERT INTO calendar_events|UPDATE calendar_events SET title)/), reads: mock.find(/FROM calendar_events e/) };
};

test('tạo, sửa với ngày không có thật: 400, không ghi gì', async () => {
    for (const method of ['createEvent', 'updateEvent']) for (const date of ['2026-02-31', '29/02/2027', '2026-13-01', 'mai']) {
        const { res, writes } = await call(method, { body: { title: 'A', date } });
        assert.equal(res.statusCode, 400, `${method} ${date}`);
        assert.equal(res.body.message, 'Ngày lịch không hợp lệ.');
        assert.equal(writes.length, 0);
    }
});

test('sửa không gửi ngày thì giữ ngày cũ; ngày nhuận có thật được nhận', async () => {
    assert.equal((await call('updateEvent', { body: { title: 'B' } })).writes[0].params[1], '2099-01-01');
    assert.equal((await call('updateEvent', { body: { date: '29/02/2028' } })).writes[0].params[1], '2028-02-29');
});

test('xem lịch: ngày hỏng hoặc khoảng quá dài trả 400 trước khi đọc sự kiện', async () => {
    for (const query of [{ from: '2026-02-31' }, { to: 'abc' }, { from: '0001-01-01', to: '9999-12-31' }, { from: '2026-01-01', to: '2040-01-01' }]) {
        const { res, reads } = await call('listEvents', { query });
        assert.equal(res.statusCode, 400, JSON.stringify(query));
        assert.equal(reads.length, 0);
    }
});

test('xem lịch: khoảng 4 năm của nút tải .ics và khoảng mặc định vẫn dùng được', async () => {
    assert.equal((await call('listEvents', { query: { from: '2026-01-01', to: '2029-12-31' } })).res.statusCode, 200);
    assert.equal((await call('listEvents')).res.statusCode, 200);
});
