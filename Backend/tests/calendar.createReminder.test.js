// Nhắc lịch ngay lúc tạo và tác vụ nền: chỉ một bên gửi, một lịch lỗi không chặn các lịch khác, không nhắc lịch đã qua.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const calendar = require('../src/modules/calendar/calendar.controller');

const NOW = '2026-12-26T03:00:00Z';
const freeze = (t) => t.mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) });

// DB giả giữ thật cột reminder_sent_at của từng dòng để hai bên tranh quyền gửi như ngoài đời.
function setup({ rows = {}, onNotify = () => {}, failRecipientsOf = null } = {}) {
    const store = rows;
    return Object.assign(createMockDb(async (sql, params) => {
        if (/^SHOW COLUMNS/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
        if (/FROM accounts a .*a\.status = 'active'/.test(sql)) {
            if (failRecipientsOf != null && Number(params[0]) === failRecipientsOf) throw new Error('DB lỗi');
            return [[{ account_id: params[0], email: null, person_id: null, display_name: 'An' }]];
        }
        if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 4 }]];
        if (/^INSERT INTO calendar_events/.test(sql)) {
            store[5] = { id: 5, clan_id: params[0], creator_account_id: params[1], title: params[2], event_date: params[3], visibility: params[7], reminder_days: params[8], repeat_yearly: params[10], reminder_sent_at: null };
            return [{ insertId: 5 }];
        }
        if (/^SELECT \* FROM calendar_events WHERE id/.test(sql)) return [[{ ...store[params[0]] }]];
        if (/^SELECT \* FROM calendar_events WHERE reminder_sent_at IS NULL/.test(sql)) return [Object.values(store).filter((r) => !r.reminder_sent_at).map((r) => ({ ...r }))];
        if (/^UPDATE calendar_events SET reminder_sent_at = NOW\(\)/.test(sql)) {
            const row = store[params.at(-1)];
            if (/reminder_sent_at IS NULL/.test(sql) && row.reminder_sent_at) return [{ affectedRows: 0 }];
            row.reminder_sent_at = NOW;
            return [{ affectedRows: 1 }];
        }
        if (/^UPDATE calendar_events SET reminder_sent_at = NULL/.test(sql)) { store[params[0]].reminder_sent_at = null; return [{ affectedRows: 1 }]; }
        if (/^INSERT INTO notifications/.test(sql)) { await onNotify(); return [{ insertId: 1 }]; }
        return [[]];
    }), { store });
}
const notified = (mock) => mock.find(/^INSERT INTO notifications/).length;
const create = async (body) => {
    const res = mockRes();
    await calendar.createEvent({ user: { id: 9, role_id: 3 }, query: {}, app: { locals: {} }, body: { title: 'Họp họ', ...body } }, res);
    return res;
};

test('tác vụ nền quét đúng lúc đang tạo lịch: chỉ gửi một lần', async (t) => {
    freeze(t);
    let swept = false;
    const mock = setup({ onNotify: async () => {
        if (swept) return;
        swept = true;
        await calendar.processDueReminders();
    } });
    const res = await create({ date: '2026-12-26' });
    assert.equal(res.statusCode, 201);
    assert.ok(swept);
    assert.equal(notified(mock), 1);
    assert.ok(res.body.event.reminder_sent_at, 'phản hồi vẫn báo đã nhắc');
});

test('nhắc lúc tạo bị lỗi: lịch vẫn tạo xong, trả lại quyền gửi để tác vụ nền nhắc sau', async (t) => {
    freeze(t);
    t.mock.method(console, 'error', () => {});
    const mock = setup({ failRecipientsOf: 9 });
    const res = await create({ date: '2026-12-26' });
    assert.equal(res.statusCode, 201, 'lịch đã nằm trong DB, báo lỗi 500 thì người dùng sẽ tạo lại lần nữa');
    assert.equal(res.body.event.reminder_sent_at, null);
    assert.equal(mock.store[5].reminder_sent_at, null);
});

test('ghi lại lịch đã qua từ lâu thì không gửi nhắc; lịch hôm qua, hôm nay vẫn nhắc như tác vụ nền', async (t) => {
    freeze(t);
    for (const [date, count] of [['2020-05-01', 0], ['2026-12-24', 0], ['2026-12-25', 1], ['2026-12-26', 1], ['2026-12-27', 0]]) {
        const mock = setup();
        assert.equal((await create({ date })).statusCode, 201);
        assert.equal(notified(mock), count, date);
    }
});

test('quét nhắc: một lịch lỗi không chặn các lịch sau nó', async (t) => {
    freeze(t);
    t.mock.method(console, 'error', () => {});
    const row = (id, creator) => ({ id, clan_id: 4, creator_account_id: creator, title: `Lịch ${id}`, event_date: '2026-12-26', visibility: 'personal', reminder_days: 0, reminder_sent_at: null });
    const mock = setup({ rows: { 1: row(1, 66), 2: row(2, 9) }, failRecipientsOf: 66 });
    const summary = await calendar.processDueReminders();
    assert.deepEqual(summary.map((item) => item.event_id), [2]);
    assert.equal(mock.store[1].reminder_sent_at, null, 'lịch lỗi được thử lại ở lần quét sau');
});
