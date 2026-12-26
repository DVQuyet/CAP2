// API lịch: quyền sửa/xóa, mã trả về, sự kiện realtime, sự kiện của quản lý trên lịch. DB giả, không cần MySQL.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');

const ROLE_IDS = { admin: 1, manager: 2, member: 3 };
const row = (extra) => ({
    id: 5, clan_id: 4, creator_account_id: 9, creator_name: 'An', title: 'Họp họ', type: 'family', note: 'Mang lễ',
    event_date: '2026-11-21', event_time: '08:00', visibility: 'global', reminder_days: 1, person_id: null, repeat_yearly: 0, ...extra,
});

// existing: dòng lịch trong DB (null = không có). clanId: dòng họ của người gọi (null = chưa thuộc dòng họ nào).
const setup = ({ existing = row(), rows = [], managerEvents = [], clanId = 4 } = {}) => createMockDb((sql) => {
    if (/^SHOW COLUMNS FROM events/.test(sql)) return [['start_date', 'end_date', 'status'].map((Field) => ({ Field }))];
    if (/^SHOW COLUMNS FROM calendar_events/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
    if (/FROM accounts a/.test(sql)) return [clanId ? [{ account_id: 9, clan_id: clanId }] : []];
    if (/FROM clans ORDER BY id/.test(sql)) return [[{ id: 77 }]];
    if (/FROM calendar_events e/.test(sql)) return [rows];
    if (/FROM events e/.test(sql)) return [managerEvents];
    if (/^SELECT \* FROM calendar_events WHERE id/.test(sql)) return [existing ? [existing] : []];
    if (/^INSERT INTO calendar_events/.test(sql)) return [{ insertId: 5 }];
    return [[]];
});

async function call(method, { role = 'member', userId = 9, params = {}, body = {}, query = {} } = {}) {
    const emits = [];
    const io = { to: (room) => ({ emit: (name, data) => emits.push({ room, name, data }) }) };
    const res = mockRes();
    await calendar[method]({ user: { id: userId, role_id: ROLE_IDS[role] }, params, body, query, app: { locals: { io } } }, res);
    return { status: res.statusCode, body: res.body, emits };
}
const written = (mock) => mock.find(/^(INSERT INTO calendar_events|UPDATE calendar_events SET title|DELETE FROM calendar_events)/);

test('thành viên không sửa, không xóa được lịch của người khác', async () => {
    for (const [method, message] of [['updateEvent', 'Bạn chỉ được sửa lịch do mình tạo.'], ['deleteEvent', 'Bạn chỉ được xóa lịch do mình tạo.']]) {
        const mock = setup({ existing: row({ creator_account_id: 50 }) });
        const { status, body, emits } = await call(method, { params: { id: '5' }, body: { title: 'Đổi' } });
        assert.equal(status, 403);
        assert.equal(body.message, message);
        assert.equal(written(mock).length, 0);
        assert.deepEqual(emits, []);
    }
});

test('sửa, xóa luôn tìm lịch trong dòng họ của người gọi; không thấy thì 404', async () => {
    for (const method of ['updateEvent', 'deleteEvent']) {
        const mock = setup({ existing: null });
        const { status, body } = await call(method, { role: 'manager', params: { id: '5' }, body: { title: 'Đổi', clan_id: 99 } });
        assert.equal(status, 404);
        assert.equal(body.message, 'Không tìm thấy lịch.');
        assert.deepEqual(mock.find(/^SELECT \* FROM calendar_events WHERE id = \? AND clan_id = \?/)[0].params, [5, 4]);
        assert.equal(written(mock).length, 0);
    }
});

test('ID lịch không phải số thì 400', async () => {
    for (const [method, message] of [['updateEvent', 'ID lịch không hợp lệ.'], ['deleteEvent', 'ID lịch không hợp lệ.']]) {
        setup();
        const { status, body } = await call(method, { params: { id: 'abc' } });
        assert.equal(status, 400);
        assert.equal(body.message, message);
    }
});

test('quản lý sửa được lịch chung của dòng họ mình và báo cho cả dòng họ', async () => {
    const mock = setup({ existing: row({ creator_account_id: 50 }) });
    const { status, body, emits } = await call('updateEvent', { role: 'manager', params: { id: '5' }, body: { title: 'Đổi' } });
    assert.equal(status, 200);
    assert.equal(body.message, 'Đã cập nhật lịch.');
    assert.equal(body.event.can_edit, true);
    assert.equal(written(mock)[0].params[5], 'global', 'không gửi phạm vi thì giữ phạm vi cũ');
    assert.equal(emits.length, 1);
    assert.equal(emits[0].room, 'clan_4');
    assert.equal(emits[0].data.action, 'calendar_event_updated');
});

test('thành viên không tạo, không đổi được lịch thành lịch chung', async () => {
    const created = setup();
    assert.equal((await call('createEvent', { body: { title: 'A', date: '2099-01-01', visibility: 'global' } })).status, 201);
    assert.equal(written(created)[0].params[7], 'personal');
    const updated = setup({ existing: row({ visibility: 'personal' }) });
    const { emits } = await call('updateEvent', { params: { id: '5' }, body: { scope: 'global' } });
    assert.equal(written(updated)[0].params[5], 'personal');
    assert.equal(emits[0].room, 'account_9', 'lịch cá nhân chỉ báo cho người tạo');
});

test('tạo lịch thiếu tên, ngày không đọc được, chưa thuộc dòng họ nào', async () => {
    for (const [body, message] of [[{ date: '2099-01-01' }, 'Tên lịch không được để trống.'], [{ title: 'A', date: 'mai' }, 'Ngày lịch không hợp lệ.']]) {
        const mock = setup();
        const result = await call('createEvent', { body });
        assert.equal(result.status, 400);
        assert.equal(result.body.message, message);
        assert.equal(written(mock).length, 0);
    }
    setup({ clanId: null });
    assert.equal((await call('createEvent', { body: { title: 'A', date: '2099-01-01' } })).status, 404);
    assert.equal((await call('listEvents')).status, 404);
});

test('xóa lịch của mình: xóa đúng dòng, báo realtime', async () => {
    const mock = setup({ existing: row({ visibility: 'personal' }) });
    const { status, body, emits } = await call('deleteEvent', { params: { id: '5' } });
    assert.equal(status, 200);
    assert.equal(body.message, 'Đã xóa lịch.');
    assert.deepEqual(written(mock)[0].params, [5]);
    assert.equal(emits[0].data.action, 'calendar_event_deleted');
});

test('quản trị chọn dòng họ qua clan_id, không chọn thì lấy dòng họ của mình rồi tới dòng họ đầu tiên', async () => {
    const clanOf = async (options, query) => {
        setup(options);
        return (await call('listEvents', { role: 'admin', query })).body.clan_id;
    };
    assert.equal(await clanOf({}, { clan_id: '12' }), 12);
    assert.equal(await clanOf({}, {}), 4);
    assert.equal(await clanOf({ clanId: null }, {}), 77);
});

test('danh sách: lịch cá nhân của người khác bị lọc ngay trong câu SQL; sự kiện của quản lý tách theo ngày trong khoảng xem', async () => {
    const managerEvents = [{ id: 3, clan_id: 4, title: 'Lễ tổ', description: null, start_date: '2026-11-29', end_date: '2026-12-02', status: 'upcoming' }];
    const mock = setup({ rows: [row({ creator_account_id: 50 })], managerEvents });
    const { status, body } = await call('listEvents', { query: { from: '2026-11-01', to: '2026-11-30' } });
    assert.equal(status, 200);
    const query = mock.find(/FROM calendar_events e/)[0];
    assert.match(query.sql, /COALESCE\(e\.visibility, 'global'\) = 'global' OR e\.creator_account_id = \?/);
    assert.equal(query.params.at(-1), 9);
    assert.deepEqual(body.events.map((event) => event.id), [5, 'manager-event-3-2026-11-29', 'manager-event-3-2026-11-30']);
    assert.deepEqual(body.events.map((event) => event.can_edit), [false, false, false]);
});

test('lỗi DB trả 500 với thông báo chung, không lộ nội dung lỗi', async (t) => {
    t.mock.method(console, 'error', () => {});
    const args = { params: { id: '5' }, body: { title: 'A', date: '2099-01-01' } };
    for (const method of ['listEvents', 'createEvent', 'updateEvent', 'deleteEvent', 'runDueReminders']) {
        createMockDb(() => { throw new Error('Table cap2.calendar_events bị hỏng'); });
        const { status, body } = await call(method, { role: 'admin', ...args });
        assert.equal(status, 500);
        assert.doesNotMatch(JSON.stringify(body), /cap2|hỏng/);
    }
});
