// "Hôm nay" trong câu tạo, xóa, tra lịch của trợ lý tính theo giờ Việt Nam, dù máy chủ chạy UTC hay giờ Việt Nam.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { buildEventCommandPayload, personEventDate } = require('../src/modules/chatbot/handlers/eventCommands');
const { describeEventMatch } = require('../src/modules/chatbot/handlers/eventHandlers');
const { isoDate } = require('../src/modules/chatbot/chatbotFormat');

const ZONES = ['UTC', 'Asia/Ho_Chi_Minh'];
const MOMENTS = [
    ['23:30 UTC ngày 14/10', '2026-10-14T23:30:00Z'], // 06:30 sáng 15/10 ở Việt Nam
    ['00:30 giờ Việt Nam ngày 15/10', '2026-10-15T00:30:00+07:00'], // máy chủ UTC còn ở 17:30 ngày 14/10
];

function clock(t, zone, at) {
    const original = process.env.TZ;
    process.env.TZ = zone;
    t.after(() => { if (original == null) delete process.env.TZ; else process.env.TZ = original; });
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse(at) });
}

for (const zone of ZONES) {
    for (const [label, at] of MOMENTS) {
        test(`${label}, máy chủ ${zone}: hôm nay là 15/10`, async (t) => {
            clock(t, zone, at);
            const birthday = (birth_date) => personEventDate({ birth_date, birth_date_precision: 'exact' }, 'birthday')?.date;
            assert.equal(birthday('1990-10-15'), '2026-10-15', 'sinh nhật đúng hôm nay chưa qua');
            assert.equal(birthday('1990-10-14'), '2027-10-14', 'sinh nhật hôm qua thì sang năm sau');

            const event = (start) => [{ title: 'Họp họ', start, end: start, time: '' }];
            assert.match(describeEventMatch(event('2026-10-15'), 'họp họ'), /hôm nay/);
            assert.match(describeEventMatch(event('2026-10-16'), 'họp họ'), /còn 1 ngày/);
            assert.match(describeEventMatch(event('2026-10-14'), 'họp họ'), /Chưa có lịch sắp tới/);

            const db = createMockDb(() => [[]]);
            await buildEventCommandPayload('xóa lịch họp họ', { clanId: 1, accountId: 2 });
            assert.equal(db.find(/FROM calendar_events WHERE clan_id/)[0].params[2], '2026-09-15', 'tìm lùi đúng 30 ngày');
        });
    }

    test(`cột DATE giữ đúng ngày ghi trong gia phả, máy chủ ${zone}`, async (t) => {
        clock(t, zone, MOMENTS[1][1]);
        assert.equal(isoDate(new Date(1990, 0, 1)), '1990-01-01');
    });
}

test('đầu năm: 00:30 ngày 01/01 giờ Việt Nam, máy chủ UTC còn ở năm cũ', (t) => {
    clock(t, 'UTC', '2027-01-01T00:30:00+07:00');
    const person = { birth_date: '1990-12-31', birth_date_precision: 'exact' };
    assert.equal(personEventDate(person, 'birthday').date, '2027-12-31');
});
