process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');
const schemas = require('../src/shared/validation/schemas');
const { daysBetween } = require('../src/shared/utils/isoCalendar');

const from = '2026-01-01';
const to = '2035-12-31';
const longEvent = { id: 3, clan_id: 4, title: 'Lễ tổ', start_date: from, end_date: to };

function setup(managerEvents = []) {
    return createMockDb((sql) => {
        if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 4 }]];
        if (/FROM events e/.test(sql)) return [managerEvents];
        if (/^SELECT \* FROM calendar_events WHERE id/.test(sql)) {
            return [[{ id: 5, clan_id: 4, creator_account_id: 9, title: 'A', event_date: from, visibility: 'personal' }]];
        }
        if (/^INSERT INTO calendar_events/.test(sql)) return [{ insertId: 5 }];
    });
}

async function list(query) {
    const res = mockRes();
    await calendar.listEvents({ user: { id: 9, role_id: 3 }, query }, res);
    return res;
}

test('sự kiện quản lý đủ mười năm và không cắt mất ngày của sự kiện tiếp theo', async () => {
    setup([longEvent, { ...longEvent, id: 5, start_date: '2035-12-30' }]);
    const res = await list({ from, to });
    assert.equal(res.statusCode, 200);
    const dates = (id) => res.body.events.filter((row) => row.manager_event_id === id).map((row) => row.date);
    const first = dates(3);
    assert.equal(first.length, daysBetween(from, to) + 1);
    assert.equal(first[0], from);
    assert.equal(first.at(-1), to);
    assert.deepEqual(dates(5), ['2035-12-30', to]);
});

test('chỉ tách các ngày nằm trong khoảng xem cuối sự kiện dài', async () => {
    setup([longEvent]);
    const res = await list({ from: '2035-12-30', to });
    assert.deepEqual(res.body.events.map((row) => row.date), ['2035-12-30', to]);
});

test('khoảng xem ngược trả 400 trước khi đọc sự kiện, cùng ngày vẫn hợp lệ', async () => {
    const db = setup();
    for (const query of [{ from: to, to: from }, { date_from: to, date_to: from }]) {
        const res = await list(query);
        assert.equal(res.statusCode, 400);
        assert.deepEqual(res.body, { success: false, message: 'Khoảng ngày xem lịch không hợp lệ.' });
    }
    assert.equal(db.find(/FROM calendar_events e/).length, 0);
    assert.equal((await list({ from, to: from })).statusCode, 200);
});

test('ngày không tồn tại kèm giờ không được chuẩn hóa khi xem lịch', async () => {
    const db = setup();
    for (const invalid of ['2026-02-31T00:00:00Z', '2026-02-31 08:00:00', '2026-02-31']) {
        const res = await list({ from: invalid, to: '2026-12-31' });
        assert.equal(res.statusCode, 400, invalid);
        assert.equal(res.body.message, 'Khoảng ngày xem lịch không hợp lệ.');
    }
    assert.equal(db.find(/FROM calendar_events e/).length, 0);
});

test('ngày bắt đầu bằng năm: kiểm cả dạng thiếu số 0 và dấu gạch chéo', async () => {
    setup();
    for (const invalid of ['2026-2-31', '2026/02/31']) {
        assert.equal((await list({ from: invalid, to: '2026-12-31' })).statusCode, 400, invalid);
    }
    assert.equal((await list({ from: '2026-2-28', to: '2026/02/28' })).statusCode, 200);
});

for (const method of ['createEvent', 'updateEvent']) {
    test(`${method} qua schema: không ghi ngày sai kèm giờ`, async () => {
        const db = setup();
        const validate = method === 'createEvent' ? schemas.createCalendarEvent : schemas.updateCalendarEvent;
        for (const key of ['date', 'event_date']) {
            const body = { title: 'A', [key]: '2026-02-31T00:00:00+07:00' };
            const req = { body, params: { id: '5' }, query: {}, user: { id: 9, role_id: 3 } };
            const res = mockRes();
            await validate(req, res, () => calendar[method](req, res));
            assert.equal(res.statusCode, 400);
            assert.equal(res.body.message, 'Ngày lịch không hợp lệ.');
        }
        assert.equal(db.find(/^(INSERT INTO calendar_events|UPDATE calendar_events SET title)/).length, 0);
    });
}

test('mốc nửa đêm Việt Nam: kiểm ngày gốc trước khi quy đổi giờ UTC', async () => {
    const db = setup();
    const res = await list({ from: '2026-12-31T17:00:00Z', to: '2027-01-01' });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(db.find(/FROM calendar_events e/)[0].params.slice(1, 3), ['2027-01-01', '2027-01-01']);
});
