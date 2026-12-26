// Lịch cá nhân là của riêng người tạo; email người tạo không lộ cho thành viên khác.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');

const row = (extra) => ({
    id: 5, clan_id: 4, creator_account_id: 50, title: 'Khám bệnh', note: 'Kết quả xét nghiệm', type: 'personal',
    event_date: '2026-11-21', visibility: 'personal', reminder_days: 0, ...extra,
});
const setup = (event) => createMockDb((sql) => {
    if (/^SHOW COLUMNS/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
    if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 4 }]];
    if (/FROM calendar_events/.test(sql)) return [[event]];
    return [[]];
});
const call = async (method, roleId, extra = {}) => {
    const res = mockRes();
    await calendar[method]({ user: { id: 9, role_id: roleId }, params: { id: '5' }, query: { from: '2026-11-01', to: '2026-11-30' }, body: {}, app: { locals: {} }, ...extra }, res);
    return res;
};

test('quản lý, quản trị không đọc, sửa, xóa được lịch cá nhân của người khác qua ID', async () => {
    for (const roleId of [1, 2]) for (const method of ['updateEvent', 'deleteEvent']) {
        const mock = setup(row());
        const res = await call(method, roleId);
        assert.equal(res.statusCode, 403, `${method} vai trò ${roleId}`);
        assert.doesNotMatch(JSON.stringify(res.body), /Khám bệnh|xét nghiệm/);
        assert.equal(mock.find(/^(UPDATE|DELETE)/).length, 0);
    }
});

test('quản lý vẫn sửa, xóa được lịch chung và lịch cá nhân của chính mình', async () => {
    for (const event of [row({ visibility: 'global' }), row({ creator_account_id: 9 })]) for (const method of ['updateEvent', 'deleteEvent']) {
        setup(event);
        assert.equal((await call(method, 2)).statusCode, 200);
    }
});

test('người tạo chưa có tên trên cây: thành viên khác thấy "Thành viên", không thấy email; quản lý và chính người đó vẫn thấy', async () => {
    const event = row({ visibility: 'global', creator_name: '', creator_email: 'quantri@example.test' });
    const nameFor = async (roleId, creator = 50) => {
        const mock = setup({ ...event, creator_account_id: creator });
        const res = await call('listEvents', roleId);
        assert.doesNotMatch(mock.find(/FROM calendar_events e/)[0].sql, /p\.first_name\), a\.email\)/);
        return res.body.events[0].creator_name;
    };
    assert.equal(await nameFor(3), 'Thành viên');
    assert.equal(await nameFor(2), 'quantri@example.test');
    assert.equal(await nameFor(3, 9), 'quantri@example.test');
});
