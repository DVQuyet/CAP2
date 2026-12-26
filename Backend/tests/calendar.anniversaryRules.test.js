// Ngày giỗ, sinh nhật tự tính: không có trước khi mất/sinh; năm dương có hai ngày giỗ âm; khớp với lịch người dùng tự ghi.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');
const { applyYearlyRecurrence } = require('../src/modules/calendar/calendarRecurrence');
const { nextOccurrence } = require('../src/modules/calendar/reminderOccurrence');

const dead = (extra) => ({ id: 3, display_name: 'Đinh Văn Hòa', is_living: 0, death_date: null, death_date_precision: 'exact', death_anniversary_lunar: null, ...extra });
const datesOf = async (person, from, to) => {
    createMockDb((sql) => (/FROM people WHERE clan_id = \?/.test(sql) ? [[person]] : [[]]));
    return (await calendar.buildYearlyPersonEvents({ clanId: 1, from, to })).map((event) => event.event_date);
};

test('không có ngày giỗ trước hoặc đúng ngày mất', async () => {
    const dates = await datesOf(dead({ death_date: '2025-06-10' }), '2023-01-01', '2027-12-31');
    assert.deepEqual(dates, ['2026-06-29', '2027-06-19'], 'giỗ đầu là lần đầu tiên');
    const recorded = await datesOf(dead({ death_date: '2025-01-01', death_date_precision: 'year', death_anniversary_lunar: '05-15' }), '2023-01-01', '2026-12-31');
    assert.deepEqual(recorded.map((date) => date.slice(0, 4)), ['2025', '2026'], 'chỉ biết năm mất: bỏ các năm trước năm mất');
});

test('không có sinh nhật trước ngày sinh', async () => {
    const person = { id: 1, display_name: 'Bé An', is_living: 1, birth_date: '2025-03-04', birth_date_precision: 'exact' };
    assert.deepEqual(await datesOf(person, '2023-01-01', '2026-12-31'), ['2025-03-04', '2026-03-04']);
});

test('ngày giỗ ghi dạng cũ "15/8" (ngày/tháng) hiểu như trợ lý; ghi hỏng thì lấy theo ngày mất', async () => {
    assert.deepEqual(await datesOf(dead({ death_anniversary_lunar: '15/8' }), '2026-01-01', '2026-12-31'), [calendar.convertLunar2SolarDate(15, 8, 2026)]);
    const byDeath = await datesOf(dead({ death_date: '1999-11-20' }), '2026-01-01', '2026-12-31');
    assert.equal(byDeath.length, 1);
    assert.deepEqual(await datesOf(dead({ death_date: '1999-11-20', death_anniversary_lunar: '13-40' }), '2026-01-01', '2026-12-31'), byDeath);
});

// Giỗ 24/11 âm: năm dương 2027 có hai lần, 01/01/2027 (năm âm 2026) và 21/12/2027 (năm âm 2027).
const [FIRST, SECOND, THIRD] = [2026, 2027, 2028].map((lunarYear) => calendar.convertLunar2SolarDate(24, 11, lunarYear));
const auto = (date) => ({ id: `death-3-${date}`, type: 'death_anniversary', person_id: 3, event_date: date, date });
const own = (extra) => ({ id: 1, type: 'death_anniversary', person_id: 3, repeat_yearly: true, event_date: FIRST, date: FIRST, ...extra });

test('năm dương có hai ngày giỗ: lịch người dùng ghi cho lần đầu năm không che mất lần cuối năm', () => {
    assert.deepEqual([FIRST, SECOND], ['2027-01-01', '2027-12-21']);
    const { userEvents, autoEvents } = applyYearlyRecurrence({
        userEvents: [own()], autoEvents: [FIRST, SECOND, THIRD].map(auto), from: '2027-01-01', to: '2029-12-31',
    });
    assert.deepEqual(userEvents.map((event) => event.event_date), [FIRST]);
    assert.deepEqual(autoEvents.map((event) => event.event_date), [SECOND, THIRD]);
});

test('nhắc lịch lặp: lần giỗ kế tiếp rơi vào cuối cùng năm dương vẫn được nhắc', () => {
    assert.equal(nextOccurrence({ ...own(), reminder_days: 1 }, '2027-12-20', [SECOND, THIRD]), SECOND);
});

test('xem một tháng cho cùng kết quả như xem cả năm: bản lặp không hiện khi ngày giỗ tự tính nằm ngoài tháng', async () => {
    const list = async (from, to) => {
        createMockDb((sql) => {
            if (/^SHOW COLUMNS/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
            if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 1 }]];
            if (/FROM people WHERE clan_id = \?/.test(sql)) return [[dead({ death_date: '1999-11-20' })]];
            if (/FROM calendar_events e/.test(sql)) return [[{ ...own({ event_date: '2025-12-17' }), clan_id: 1, creator_account_id: 9, visibility: 'personal', repeat_yearly: 1, title: 'Giỗ ông' }]];
            return [[]];
        });
        const res = mockRes();
        await calendar.listEvents({ user: { id: 9, role_id: 3 }, query: { from, to }, body: {}, app: { locals: {} } }, res);
        return res.body.events.map((event) => event.event_date).filter((date) => date.startsWith('2026-12'));
    };
    // Giỗ 13/10 âm của năm 2026 rơi vào 21/11/2026, nên tháng 12 không có gì.
    assert.deepEqual(await list('2026-01-01', '2026-12-31'), []);
    assert.deepEqual(await list('2026-12-01', '2026-12-31'), []);
});
