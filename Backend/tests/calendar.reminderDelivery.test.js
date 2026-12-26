process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const email = require('../src/shared/utils/email');

const event = {
    id: 8, clan_id: 4, creator_account_id: 50, title: 'Giỗ bà Kín', event_date: '2026-12-26',
    type: 'death_anniversary', visibility: 'global', person_id: 2, reminder_days: 0, reminder_sent_at: null,
};
const account = (account_id, role_id) => ({ account_id, role_id, email: account_id + '@example.test' });
const recipients = [account(9, 3), account(10, 3), account(50, 3), account(100, 2)];

function setup(t, {
    visibility = 'managers', children = [], edit = {}, recurring = false, smtp = true, fail = () => false, members = recipients,
} = {}) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-26T03:00:00Z') });
    const emails = [];
    const saved = [];
    t.mock.method(console, 'error', () => {});
    t.mock.method(email, 'isSmtpConfigured', () => smtp);
    t.mock.method(email, 'sendMail', async ({ to }) => emails.push(to));
    const path = require.resolve('../src/modules/calendar/calendarReminder.service');
    delete require.cache[path];
    const { processDueReminders, remindOnCreate } = require(path);
    let row = recurring ? { ...event, event_date: '2024-12-26', repeat_yearly: 1 } : { ...event };
    const db = createMockDb((sql, params) => {
        if (/^SHOW COLUMNS FROM calendar_events/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
        if (/^SELECT \* FROM calendar_events WHERE reminder_sent_at/.test(sql)) {
            return [row.event_date < params.at(-1) || row.reminder_sent_at ? [] : [{ ...row }]];
        }
        if (/WHERE repeat_yearly = 1/.test(sql)) {
            return [row.repeat_yearly && row.event_date < params[0] ? [{ ...row }] : []];
        }
        if (/^UPDATE calendar_events SET reminder_sent_at = (NOW|GREATEST)/.test(sql)) {
            if (!edit) return [{ affectedRows: 0 }];
            row = { ...row, ...edit, reminder_sent_at: new Date() };
            return [{ affectedRows: 1 }];
        }
        if (/^SELECT \* FROM calendar_events WHERE id/.test(sql)) return [[{ ...row }]];
        if (/^UPDATE calendar_events SET reminder_sent_at = NULL/.test(sql)) {
            row.reminder_sent_at = null;
            return [{ affectedRows: 1 }];
        }
        if (/WHERE a.id = \? AND a.status/.test(sql)) return [[account(50, 3)]];
        if (/FROM accounts a/.test(sql)) {
            return [members.map((row) => /a\.role_id,/.test(sql) ? row : { ...row, role_id: undefined })];
        }
        if (/FROM families WHERE clan_id/.test(sql)) return [[{ id: 1, father_id: 1, mother_id: 2, visibility }]];
        if (/JOIN children/.test(sql)) return [children];
        if (/^SHOW COLUMNS FROM notifications/.test(sql)) return [[{ Field: 'receiver_account_id' }]];
        if (/^INSERT INTO notifications/.test(sql)) {
            // Một câu có thể ghi nhiều người; một dòng hỏng thì cả câu không ghi gì.
            const rows = Array.from({ length: params.length / 6 }, (_, index) => params.slice(index * 6, index * 6 + 6));
            if (rows.some(([accountId]) => fail(accountId))) throw new Error('DB lỗi');
            saved.push(...rows);
            return [{ insertId: 1 }];
        }
    });
    const notifications = () => saved.map(([accountId]) => accountId);
    return { db, saved, processDueReminders, remindOnCreate, notifications, emails, current: () => row };
}

test('người bị ẩn: chỉ người tạo và quản lý nhận thông báo lẫn email', async (t) => {
    const run = setup(t);
    await run.processDueReminders();
    assert.deepEqual(run.notifications(), [50, 100]);
    assert.deepEqual(run.emails, ['50@example.test', '100@example.test']);
    assert.equal(run.db.find(/FROM families WHERE clan_id/).length, 1);
});

test('quan hệ công khai: thành viên vẫn nhận cả hai kênh', async (t) => {
    const run = setup(t, { visibility: 'public' });
    await run.processDueReminders();
    assert.deepEqual(run.notifications(), recipients.map((row) => row.account_id));
    assert.deepEqual(run.emails, recipients.map((row) => row.email));
});

test('người vẫn là con trong cây không bị ẩn khi nhắc lịch', async (t) => {
    const run = setup(t, { children: [{ person_id: 2 }] });
    await run.processDueReminders();
    assert.deepEqual(run.notifications(), recipients.map((row) => row.account_id));
});

for (const recurring of [false, true]) {
    test(`đổi sang cá nhân lúc giành gửi: dùng nội dung mới, đúng ngày (lặp: ${recurring})`, async (t) => {
        const run = setup(t, { recurring, edit: { visibility: 'personal', title: 'Họp họ' } });
        await run.processDueReminders();
        assert.deepEqual(run.notifications(), [50]);
        assert.deepEqual(run.emails, ['50@example.test']);
        assert.match(run.db.find(/^INSERT INTO notifications/)[0].params[4], /Họp họ vào ngày 26\/12\/2026/);
    });
}

test('dời ngày lúc giành gửi: không nhắc ngày cũ, để lại cho hạn mới', async (t) => {
    const run = setup(t, { edit: { event_date: '2099-01-01' } });
    assert.deepEqual(await run.processDueReminders(), []);
    assert.deepEqual(run.notifications(), []);
    assert.deepEqual(run.emails, []);
    assert.equal(run.current().reminder_sent_at, null);
});

test('xóa trước khi giành gửi: bỏ qua cả hai kênh', async (t) => {
    const run = setup(t, { edit: null });
    assert.deepEqual(await run.processDueReminders(), []);
    assert.deepEqual(run.notifications(), []);
    assert.deepEqual(run.emails, []);
});

test('ghi thông báo lỗi, không có SMTP: trả quyền rồi thử lại ở lượt sau', async (t) => {
    let broken = true;
    const run = setup(t, { smtp: false, fail: () => broken });
    const summary = await run.processDueReminders();
    assert.equal(run.current().reminder_sent_at, null);
    assert.deepEqual(summary, []);
    broken = false;
    const [sent] = await run.processDueReminders();
    assert.equal(sent.notificationCount, 2);
    assert.ok(run.current().reminder_sent_at);
    assert.deepEqual(run.emails, []);
});

test('chỉ một người nhận được thông báo: không nhắc trùng', async (t) => {
    const run = setup(t, { smtp: false, fail: (id) => id === 50 });
    const [sent] = await run.processDueReminders();
    assert.equal(sent.notificationCount, 1);
    assert.equal(sent.emailSent, 0);
    assert.deepEqual(await run.processDueReminders(), []);
    assert.deepEqual(run.notifications(), [100]);
});

test('dòng họ 1.000 người: ghi thông báo theo nhóm, vẫn đủ người và đúng nội dung', async (t) => {
    const members = Array.from({ length: 1000 }, (_, index) => ({ ...account(index + 1, 3), person_id: index + 5001 }));
    const run = setup(t, { visibility: 'public', members });
    const [sent] = await run.processDueReminders();
    assert.deepEqual(sent, { event_id: 8, notificationCount: 1000, emailSent: 1000, emailSkipped: 0, emailFailed: 0 });
    assert.deepEqual(run.saved, members.map(({ account_id, person_id }) => [account_id, person_id, 'calendar_reminder',
        'Nhắc lịch: Giỗ bà Kín', 'Giỗ bà Kín vào ngày 26/12/2026.', '/user/calendar']));
    assert.deepEqual(run.emails, members.map((row) => row.email));
    assert.equal(run.db.find(/^INSERT INTO notifications/).length, 4);
    // Trước đây hơn 1.000 câu: mỗi người một INSERT. Tính cả các câu dò cột chạy một lần mỗi tiến trình.
    assert.ok(run.db.calls.length <= 14, String(run.db.calls.length));
});

test('một nhóm lỗi: chỉ nhóm đó ghi lại từng người, chỉ mất đúng người lỗi', async (t) => {
    const members = Array.from({ length: 600 }, (_, index) => account(index + 1, 3));
    const run = setup(t, { visibility: 'public', smtp: false, members, fail: (id) => id === 300 });
    const [sent] = await run.processDueReminders();
    assert.equal(sent.notificationCount, 599);
    assert.deepEqual(run.notifications(), members.map((row) => row.account_id).filter((id) => id !== 300));
    assert.equal(run.db.find(/^INSERT INTO notifications/).length, 3 + 250);
});

test('chỉ gửi được email: giữ dấu đã gửi', async (t) => {
    const run = setup(t, { fail: () => true });
    const [sent] = await run.processDueReminders();
    assert.equal(sent.notificationCount, 0);
    assert.equal(sent.emailSent, 2);
    assert.deepEqual(await run.processDueReminders(), []);
    assert.deepEqual(run.emails, ['50@example.test', '100@example.test']);
});

test('vừa qua nửa đêm Việt Nam: tạo lịch lặp có ngày gốc hôm qua vẫn nhắc một lần', async (t) => {
    const run = setup(t);
    t.mock.timers.setTime(Date.parse('2026-12-26T17:00:00Z'));
    const row = run.current();
    row.repeat_yearly = 1;
    const sent = await run.remindOnCreate(row, { eventDate: row.event_date, reminderDays: 0, repeatYearly: 1 });
    assert.equal(sent, true);
    assert.deepEqual(run.notifications(), [50, 100]);
    assert.deepEqual(await run.processDueReminders(), []);
});
