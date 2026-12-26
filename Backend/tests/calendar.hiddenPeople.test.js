// GET /api/calendar/events: thành viên thường không nhận sinh nhật, giỗ của người bị ẩn trên cây (quan hệ chỉ quản lý thấy),
// và không nhận email của người tạo lịch.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { listEvents } = require('../src/modules/calendar/calendar.controller');

const person = (id, name) => ({ id, display_name: name, is_living: 1, birth_date: '2000-02-29', birth_date_precision: 'exact' });
const PEOPLE = [person(1, 'Trần Văn Lực'), person(2, 'Lê Thị Kín')];
const saved = (id, extra) => ({ id, clan_id: 4, creator_account_id: 50, creator_name: '', creator_email: 'nguoitao@example.org', event_date: '2020-02-10', repeat_yearly: 1, visibility: 'global', ...extra });

// Email chỉ có trong kết quả khi câu SQL thật sự đọc nó.
const setup = (rows, visibility = 'managers') => createMockDb((sql) => {
    if (/SHOW COLUMNS FROM calendar_events WHERE Field IN/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
    if (/FROM calendar_events e/.test(sql)) {
        return [rows.map((row) => (/a\.email/.test(sql) ? { ...row, creator_name: row.creator_name || row.creator_email } : { ...row, creator_email: undefined }))];
    }
    if (/FROM accounts a/.test(sql)) return [[{ clan_id: 4 }]];
    if (/FROM people WHERE clan_id/.test(sql)) return [PEOPLE];
    if (/FROM families WHERE clan_id/.test(sql)) return [[{ id: 1, father_id: 1, mother_id: 2, visibility }]];
    return [[]];
});

async function ask(roleId, year, userId = 9) {
    const res = mockRes();
    await listEvents({ user: { id: userId, role_id: roleId }, query: { from: `${year}-02-01`, to: `${year}-03-01` }, body: {} }, res);
    assert.equal(res.statusCode, 200);
    return res.body.events;
}
const brief = (events) => events.map((event) => [event.person_id ?? null, event.date]);

test('thành viên thường không thấy sinh nhật và giỗ của người bị ẩn; quản lý thấy đủ; sinh 29/02 vẫn theo từng năm', async () => {
    setup([saved(8, { type: 'death_anniversary', person_id: 2, title: 'Giỗ bà Kín' }), saved(9, { type: 'family', title: 'Họp họ', event_date: '2020-02-11' })]);
    const member = await ask(3, 2027);
    assert.doesNotMatch(JSON.stringify(member), /Kín/);
    assert.deepEqual(brief(member), [[null, '2027-02-11'], [1, '2027-02-28']]);
    assert.deepEqual(brief(await ask(3, 2028)), [[null, '2028-02-11'], [1, '2028-02-29']]);
    assert.equal((await ask(2, 2028)).length, 4);
});

test('không có quan hệ nhạy cảm thì không ẩn ai; lịch do chính mình tạo cho người bị ẩn vẫn còn', async () => {
    const own = saved(8, { type: 'death_anniversary', person_id: 2, title: 'Giỗ bà Kín', creator_account_id: 9 });
    setup([own], 'public');
    assert.equal((await ask(3, 2028)).length, 3);
    setup([own]);
    assert.deepEqual(brief(await ask(3, 2028)), [[2, '2028-02-10'], [1, '2028-02-29']]);
});

test('người tạo lịch chưa gắn hồ sơ: hiện "Thành viên", không lộ email tài khoản', async () => {
    setup([saved(9, { type: 'family', title: 'Họp họ', event_date: '2027-02-11' })]);
    const [event] = await ask(3, 2027);
    assert.equal(event.creator_name, 'Thành viên');
    assert.doesNotMatch(JSON.stringify(event), /example\.org/);
});
