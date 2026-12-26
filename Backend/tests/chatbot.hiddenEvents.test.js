// Lịch chung gắn với người bị ẩn trên cây: trang lịch không cho thành viên thường thấy thì trợ lý cũng không được đọc ra.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { handleEventLookup, handlePersonAnniversary } = require('../src/modules/chatbot/handlers/eventHandlers');
const { handleEventsIntent } = require('../src/modules/chatbot/dataIntentHandlers');
const { buildEventCommandPayload } = require('../src/modules/chatbot/handlers/eventCommands');
const { vietnamToday } = require('../src/shared/utils/vietnamDate');
const { addDays } = require('../src/shared/utils/isoCalendar');

const MEMBER = { id: 9, role_id: 3, role_name: 'member' };
const MANAGER = { id: 9, role_id: 2, role_name: 'manager' };
const soon = addDays(vietnamToday(), 5);
const saved = (extra) => ({ id: 8, clan_id: 4, title: 'Giỗ bà Kín', type: 'death_anniversary', person_id: 2, creator_account_id: 50, visibility: 'global', event_date: soon, event_time: '09:00', repeat_yearly: 1, ...extra });

const setup = (rows) => createMockDb(async (sql) => {
    if (/SHOW COLUMNS FROM calendar_events/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
    if (/FROM calendar_events/.test(sql)) return [rows];
    if (/FROM families WHERE clan_id/.test(sql)) return [[{ id: 1, father_id: 1, mother_id: 2, visibility: 'managers' }]];
    return [[]];
});

const base = (user) => ({ clanId: 4, accountId: 9, user });
const lookup = (user) => handleEventLookup({ ...base(user), parsed: { intent: 'event_lookup', entities: { keyword: 'Giỗ' } } });
const prefer = (user) => handlePersonAnniversary({ ...base(user), currentMemberId: null, parsed: { intent: 'person_anniversary', entities: { preferEvent: 'Giỗ', source: 'kinship' } } });
const upcoming = (user) => handleEventsIntent({ ...base(user), message: 'Sắp tới có sự kiện gì?', parsed: { intent: 'events_upcoming', entities: {} }, context: {}, planner: {} });
const edit = (user) => buildEventCommandPayload('đổi giờ giỗ bà kín sang 10h', base(user));

for (const [name, ask] of Object.entries({ lookup, prefer, upcoming, edit })) {
    test(`${name}: thành viên thường không nhận tiêu đề và ngày của lịch gắn người bị ẩn, quản lý thì thấy`, async () => {
        setup([saved(), saved({ id: 9, title: 'Giỗ tổ', person_id: null })]);
        const member = JSON.stringify(await ask(MEMBER));
        assert.doesNotMatch(member, /Giỗ bà Kín/);
        assert.match(JSON.stringify(await ask(MANAGER)), /Giỗ bà Kín/);
    });
}

test('lịch gắn người bị ẩn nhưng do chính người hỏi tạo thì vẫn thấy; lịch không gắn ai thì giữ', async () => {
    setup([saved({ creator_account_id: 9 })]);
    assert.match((await lookup(MEMBER)).answer, /Giỗ bà Kín/);
    setup([saved({ title: 'Giỗ tổ', person_id: null })]);
    assert.match((await lookup(MEMBER)).answer, /Giỗ tổ/);
});
