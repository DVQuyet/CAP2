// Nhắc lịch: mở lịch không quét nhắc, sự kiện lặp hằng năm được nhắc mỗi năm, sửa lịch lưu person_id/repeat_yearly, email escape HTML.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const { test } = require('node:test');
const assert = require('assert');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { nextOccurrence, dueWindowStart } = require('../src/modules/calendar/reminderOccurrence');
const { buildReminderEmail } = require('../src/modules/calendar/reminderEmail');

const loadFreshCalendar = () => {
    delete require.cache[require.resolve('../src/modules/calendar/calendar.controller')];
    return require('../src/modules/calendar/calendar.controller');
};
const TODAY = '2026-12-26';
const freeze = t => t.mock.timers.enable({ apis: ['Date'], now: Date.parse(TODAY) });
const yearly = (extra) => ({
    id: 7, clan_id: 1, creator_account_id: 9, title: 'Họp họ', type: 'family', visibility: 'personal', person_id: null,
    event_date: '2024-12-28', reminder_days: 3, repeat_yearly: 1, reminder_sent_at: '2025-12-25 08:00:00', sent_seconds: Date.parse('2025-12-25') / 1000, ...extra,
});

// Như DB thật: chỉ trả những cột câu SELECT xin.
const pickSelected = (sql, rows) => {
    const list = /^SELECT (.*?) FROM/.exec(sql)[1];
    if (list.startsWith('*')) return rows;
    const columns = list.split(', ').map((column) => column.split(' AS ').pop());
    return rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]])));
};

// DB giả: truy vấn sự kiện lặp trả `rows`; claimOk = false mô phỏng tiến trình khác đã giành quyền gửi.
const setup = ({ rows = [], hasColumns = true, people = [], claimOk = true, existing = null } = {}) => createMockDb((sql) => {
    if (/^SHOW COLUMNS FROM calendar_events/.test(sql)) return [hasColumns ? [{ Field: 'person_id' }, { Field: 'repeat_yearly' }] : []];
    if (/FROM calendar_events WHERE repeat_yearly = 1/.test(sql)) return [pickSelected(sql, rows)];
    if (/^UPDATE calendar_events SET reminder_sent_at = (NOW|GREATEST)\(/.test(sql)) return [{ affectedRows: claimOk ? 1 : 0 }];
    if (/FROM people WHERE clan_id = \?/.test(sql)) return [people];
    if (/^SELECT id FROM people WHERE id = \? AND clan_id = \?/.test(sql)) return [[{ id: 3 }]];
    if (/^INSERT INTO calendar_events/.test(sql)) return [{ insertId: 7 }];
    if (/^SELECT \* FROM calendar_events WHERE id/.test(sql)) return [existing ? [existing] : rows];
    if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 1, email: 'a@b.c', person_id: 90, display_name: 'A' }]];
    if (/^INSERT INTO notifications/.test(sql)) return [{ insertId: 1 }];
    return [[]];
});
const messages = (mock) => mock.find(/^INSERT INTO notifications/).map((c) => c.params[4]);

test('nextOccurrence: lấy lần lặp gần nhất từ hôm qua trở đi, qua năm mới, 29/02', () => {
    assert.strictEqual(nextOccurrence(yearly(), TODAY), '2026-12-28');
    assert.strictEqual(nextOccurrence(yearly({ event_date: '2024-12-25' }), TODAY), '2026-12-25', 'hôm qua vẫn còn được nhắc');
    assert.strictEqual(nextOccurrence(yearly({ event_date: '2020-01-02' }), TODAY), '2027-01-02');
    assert.strictEqual(nextOccurrence(yearly({ event_date: '2024-02-29' }), TODAY), '2027-02-28');
});

test('nextOccurrence: có ngày giỗ tự tính thì theo ngày đó, bỏ ngày cùng năm với sự kiện gốc', () => {
    assert.strictEqual(nextOccurrence(yearly({ event_date: '2025-11-21' }), TODAY, ['2027-11-10']), '2027-11-10');
    assert.strictEqual(nextOccurrence(yearly({ event_date: '2026-12-20' }), TODAY, ['2026-12-27', '2027-12-16']), '2027-12-16');
});

test('dueWindowStart: chỉ đến hạn khi đã vào khoảng nhắc và lần này chưa nhắc', () => {
    const at = (extra) => dueWindowStart({ occurrence: '2026-12-28', reminderDays: 3, today: TODAY, sentOn: null, ...extra });
    assert.strictEqual(at(), '2026-12-25');
    assert.strictEqual(at({ sentOn: '2025-12-25' }), '2026-12-25', 'năm ngoái đã nhắc, năm nay vẫn nhắc');
    assert.strictEqual(at({ sentOn: '2026-12-25' }), null, 'năm nay đã nhắc');
    assert.strictEqual(at({ reminderDays: 1 }), null, 'chưa tới ngày nhắc');
    // Nhắc trước 365 ngày: lần trước nhắc muộn 1 ngày vẫn không nuốt mất lần sau.
    assert.ok(dueWindowStart({ occurrence: '2027-12-28', reminderDays: 365, today: '2027-12-28', sentOn: '2026-12-29' }));
});
test('quét nhắc: sự kiện lặp đã nhắc năm trước được nhắc lại, ghi đúng ngày của năm nay', async (t) => {
    freeze(t);
    const mock = setup({ rows: [yearly()] });
    const summary = await loadFreshCalendar().processDueReminders();
    assert.deepStrictEqual(summary.map((s) => s.event_id), [7]);
    assert.match(messages(mock)[0], /28\/12\/2026/);
    // Đồng hồ DB có thể chậm hơn Node vài giây lúc nửa đêm: dấu đã nhắc không được rơi trước ngày bắt đầu nhắc.
    const claim = mock.find(/^UPDATE calendar_events SET reminder_sent_at = GREATEST\(NOW\(\), FROM_UNIXTIME\(\?\)\)/)[0];
    assert.match(claim.sql, /reminder_sent_at IS NULL OR reminder_sent_at < FROM_UNIXTIME\(\?\)/);
    const windowStart = Date.parse('2026-12-24T17:00Z') / 1000;
    assert.deepStrictEqual(claim.params, [windowStart, 7, windowStart]);
});
test('quét nhắc: danh sách lịch lặp không kéo ghi chú, thông báo vẫn đủ tiêu đề và ghi chú đọc lại từ lịch sắp gửi', async (t) => {
    freeze(t);
    const rows = [yearly({ note: 'x'.repeat(2000), title: 'Họp họ đầu năm' })];
    const mock = setup({ rows });
    const [sent] = await loadFreshCalendar().processDueReminders();
    assert.deepStrictEqual(sent, { event_id: 7, notificationCount: 1, emailSent: 0, emailSkipped: 1, emailFailed: 0 });
    assert.deepStrictEqual(messages(mock), ['Họp họ đầu năm vào ngày 28/12/2026.']);
    const { sql } = mock.find(/repeat_yearly = 1/)[0];
    assert.doesNotMatch(sql, /\*|note|title/);
    assert.ok(JSON.stringify(pickSelected(sql, rows)).length < 200);
    assert.ok(JSON.stringify(rows).length > 2000);
});
test('quét nhắc: đã nhắc trong năm, chưa tới hạn, hoặc tiến trình khác đã giành thì không gửi', async (t) => {
    freeze(t);
    for (const options of [
        { rows: [yearly({ sent_seconds: Date.parse('2026-12-25') / 1000 })] },
        { rows: [yearly({ event_date: '2024-06-01' })] },
        { rows: [yearly()], claimOk: false },
    ]) {
        const mock = setup(options);
        assert.deepStrictEqual(await loadFreshCalendar().processDueReminders(), []);
        assert.deepStrictEqual(messages(mock), []);
    }
});
test('quét nhắc: giỗ gắn người nhắc theo ngày âm của năm nay, không theo ngày dương gốc', async (t) => {
    freeze(t);
    // Giỗ 18/11 âm rơi vào 26/12/2026; ngày dương gốc 07/01 không phải ngày giỗ năm nay.
    const people = [{ id: 3, display_name: 'Đinh Văn Hòa', is_living: 0, death_anniversary_lunar: '11-18' }];
    const mock = setup({ rows: [yearly({ type: 'death_anniversary', person_id: 3, event_date: '2025-01-07' })], people });
    const calendar = loadFreshCalendar();
    const expected = calendar.convertLunar2SolarDate(18, 11, 2026);
    assert.strictEqual(expected, '2026-12-26');
    await calendar.processDueReminders();
    assert.match(messages(mock)[0], /26\/12\/2026/);
});
test('quét nhắc: DB chưa có cột lặp thì không truy vấn sự kiện lặp, không lỗi', async () => {
    const mock = setup({ hasColumns: false });
    await loadFreshCalendar().processDueReminders(1);
    assert.strictEqual(mock.find(/repeat_yearly = 1/).length, 0);
});
test('quét nhắc theo dòng họ: truy vấn sự kiện lặp cũng lọc clan_id', async (t) => {
    freeze(t);
    const mock = setup();
    await loadFreshCalendar().processDueReminders(4);
    const query = mock.find(/repeat_yearly = 1/)[0];
    assert.match(query.sql, /AND clan_id = \?/);
    assert.deepStrictEqual(query.params, ['2026-12-25', 4]);
});

test('listEvents: mở lịch không quét nhắc việc', async () => {
    const mock = setup({ rows: [yearly()] });
    const res = mockRes();
    await loadFreshCalendar().listEvents({ user: { id: 9, role_name: 'member' }, query: {}, body: {}, app: { locals: {} } }, res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(mock.find(/reminder_sent_at IS NULL|SET reminder_sent_at/).length, 0);
});
const createWith = async (options) => {
    const body = { title: 'Họp họ', date: '2020-12-28', type: 'family', reminder_days: 3, repeat_yearly: 1 };
    const mock = setup({ ...options, existing: yearly({ event_date: body.date, reminder_sent_at: null }) });
    const res = mockRes();
    await loadFreshCalendar().createEvent({ user: { id: 9, role_name: 'member' }, body, query: {}, app: { locals: {} } }, res);
    assert.strictEqual(res.statusCode, 201);
    return messages(mock);
};
test('createEvent: lịch lặp có ngày gốc đã qua chỉ nhắc khi lần lặp kế tiếp tới hạn, theo ngày của lần đó', async (t) => {
    freeze(t);
    const base = { event_date: '2020-12-28', sent_seconds: null };
    const sent = await createWith({ rows: [yearly(base)] });
    assert.strictEqual(sent.length, 1);
    assert.match(sent[0], /28\/12\/2026/);
    t.mock.timers.setTime(Date.parse('2026-06-01'));
    assert.deepStrictEqual(await createWith({ rows: [yearly(base)] }), []);
});
const update = async (body, options = {}) => {
    const mock = setup({ existing: yearly({ person_id: 3 }), ...options });
    const res = mockRes();
    await loadFreshCalendar().updateEvent({ params: { id: '7' }, user: { id: 9, role_name: 'member' }, body, query: {}, app: { locals: {} } }, res);
    return { res, sql: mock.find(/^UPDATE calendar_events SET title/)[0] };
};

test('updateEvent: lưu person_id và repeat_yearly gửi lên', async () => {
    const { res, sql } = await update({ person_id: 4, repeat_yearly: false });
    assert.strictEqual(res.statusCode, 200);
    assert.match(sql.sql, /person_id = \?, repeat_yearly = \?/);
    assert.deepStrictEqual(sql.params.slice(-3), [4, 0, 7]);
});

test('updateEvent: không gửi hai trường thì giữ giá trị cũ, gửi null thì gỡ người', async () => {
    assert.deepStrictEqual((await update({ title: 'Đổi tên' })).sql.params.slice(-3), [3, 1, 7]);
    assert.deepStrictEqual((await update({ person_id: null })).sql.params.slice(-3), [null, 1, 7]);
});

test('updateEvent: DB chưa có cột vẫn sửa được, không nhắc tới cột mới', async () => {
    const { res, sql } = await update({ title: 'Đổi tên', person_id: 4 }, { hasColumns: false });
    assert.strictEqual(res.statusCode, 200);
    assert.doesNotMatch(sql.sql, /person_id|repeat_yearly/);
});

test('email nhắc lịch escape HTML ở mọi chỗ người dùng nhập', () => {
    const { html, text, subject } = buildReminderEmail({
        recipient: { display_name: '<b>A</b>' },
        event: { title: '<img src=x onerror=1>', note: '<a href="http://x">bấm</a>', event_time: '<i>8</i>' },
        eventDate: '28/12/2026',
    });
    assert.doesNotMatch(html, /<img|<a |<b>|<i>/);
    assert.match(html, /&lt;img src=x onerror=1&gt;/);
    assert.match(text, /<img src=x onerror=1>/, 'bản chữ thường giữ nguyên');
    assert.match(subject, /Nhắc lịch: <img/);
});
