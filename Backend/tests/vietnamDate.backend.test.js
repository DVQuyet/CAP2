const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { getAssignedEvents } = require('../src/modules/member/memberTask.controller');
const { computeManagerEventStatusSql } = require('../src/modules/manager/event.service');
const { toIsoDate } = require('../src/modules/calendar/lunarConversion');
const { fmtSqlDate } = require('../src/modules/member/memberAccount.helpers');
const fund = require('../src/modules/fund/fund.controller');
const { prepareImport } = require('../src/modules/fund/fundImport.service');
const { contributionCounts } = require('../src/modules/fund/fund.repository');
const { resolveRange, loadFundAggregates } = require('../src/modules/ai/fundSummary.service');

const now = new Date('2026-10-14T18:30:00Z');
const newYear = new Date('2026-12-31T17:00:00Z');
const today = '2026-10-15';
const req = { user: { id: 9, role_id: 1 }, query: { clan_id: 1 }, app: { locals: {} }, body: {} };
function clock(t, at = now) {
    const zone = process.env.TZ;
    process.env.TZ = 'UTC';
    t.after(() => { if (zone == null) delete process.env.TZ; else process.env.TZ = zone; });
    t.mock.timers.enable({ apis: ['Date'], now: at.getTime() });
}
function setup(t, rows = []) {
    const path = require.resolve('../src/modules/calendar/calendar.controller');
    const saved = require.cache[path];
    delete require.cache[path];
    t.after(() => { if (saved) require.cache[path] = saved; else delete require.cache[path]; });
    const calendar = require(path);
    const db = createMockDb(sql => {
        if (/SHOW COLUMNS FROM calendar_events/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
        if (/FROM accounts a/.test(sql)) return [[{ clan_id: 1, account_id: 9 }]];
        if (/FROM calendar_events WHERE repeat_yearly/.test(sql)) return [rows];
        if (/INSERT INTO calendar_events/.test(sql)) return [{ insertId: 5 }];
        if (/SELECT \* FROM calendar_events WHERE id/.test(sql)) return [rows];
        if (/SET reminder_sent_at = (NOW|GREATEST)/.test(sql)) return [{ affectedRows: 1 }];
        return [[]];
    });
    return { calendar, db };
}
const event = { id: 5, title: 'Họp họ', clan_id: 1, creator_account_id: 9, visibility: 'personal',
    event_date: '2024-10-16', reminder_days: 1, repeat_yearly: 1 };

test('VN19 trạng thái lịch và khoảng mặc định sang năm mới', async (t) => {
    clock(t, newYear);
    const { calendar, db } = setup(t);
    const res = mockRes();
    await calendar.listEvents(req, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(db.find(/FROM calendar_events e/)[0].params.slice(1, 3), ['2027-01-01', '2027-12-31']);
    const status = db.find(/FROM events e/)[0];
    assert.doesNotMatch(status.sql, /CURDATE/);
    assert.deepEqual(status.params, ['2027-01-01', '2027-01-01', '2027-01-01', 1, '2027-01-01', '2027-12-31']);
});
test('VN20 nhắc thường và lặp dùng cùng ngày, đúng dòng họ', async (t) => {
    clock(t);
    const { calendar, db } = setup(t);
    await calendar.processDueReminders(1);
    const regular = db.find(/WHERE reminder_sent_at IS NULL/)[0];
    const recurring = db.find(/WHERE repeat_yearly/)[0];
    assert.doesNotMatch(regular.sql + recurring.sql, /CURDATE|CURRENT_DATE/);
    assert.deepEqual(regular.params, [1, today, '2026-10-14']);
    assert.deepEqual(recurring.params, ['2026-10-14', 1]);
});
test('VN21 chặn nhắc lặp từ đúng nửa đêm Việt Nam kể cả khi tranh quyền gửi', async (t) => {
    clock(t);
    const sent = Date.parse('2026-10-14T17:00Z') / 1000;
    const { calendar, db } = setup(t, [{ ...event, sent_seconds: sent - 1 }, { ...event, id: 6, sent_seconds: sent }]);
    const result = await calendar.processDueReminders();
    assert.deepEqual(result.map(item => item.event_id), [5]);
    const [claim] = db.find(/SET reminder_sent_at = GREATEST/);
    assert.match(claim.sql, /reminder_sent_at < FROM_UNIXTIME\(\?\)/);
    assert.deepEqual(claim.params, [sent, 5, sent]);
});
test('VN22 tạo lịch ngày mai nhắc trước một ngày phải gửi ngay', async (t) => {
    clock(t);
    const item = { ...event, event_date: '2026-10-16', repeat_yearly: 0 };
    const { calendar, db } = setup(t, [item]);
    const res = mockRes();
    await calendar.createEvent({ ...req, body: item }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(db.find(/SET reminder_sent_at = NOW/).length, 1);
});
test('VN23 trạng thái sự kiện thành viên giữ đúng tham số phân trang', async (t) => {
    clock(t);
    const { db } = setup(t);
    await getAssignedEvents({ ...req, query: { limit: '4', before_id: '2' } }, mockRes());
    const [q] = db.find(/my_task_count/);
    assert.doesNotMatch(q.sql, /CURDATE/);
    assert.deepEqual(q.params, [today, today, today, 9, 9, 1, 2, 5]);
});
test('VN24 SQL trạng thái quản lý được tính lại mỗi lần ghép truy vấn', (t) => {
    clock(t);
    assert.match(String(computeManagerEventStatusSql), /'2026-10-15'/);
    t.mock.timers.tick(86400000);
    assert.match(String(computeManagerEventStatusSql), /'2026-10-16'/);
});
test('VN25 mốc đủ 18 tuổi tính đóng quỹ', async (t) => {
    clock(t);
    const db = createMockDb(() => [[{}]]);
    await contributionCounts(1, new Set(['adults_all']));
    assert.deepEqual(db.calls[0].params, [today, 1]);
    assert.doesNotMatch(db.calls[0].sql, /CURDATE/);
});
test('VN26 nhập Excel thiếu ngày thu, giữ thời điểm ghi khoản chi', (t) => {
    clock(t);
    const rows = prepareImport(1, [{ type: 'income', amount: 1 }, { type: 'expense', note: 'Chi', amount: 2 }]);
    assert.equal(rows.income[0][2], today);
    assert.equal(rows.expenses[0][2].getTime(), now.getTime());
});
for (const [method, index] of [['addIncome', 5], ['reportPayment', 4]]) {
    test('VN27 ngày đóng quỹ ' + method, async (t) => {
        clock(t);
        const db = createMockDb(sql => {
            if (/INSERT INTO event_contributions/.test(sql)) return [{ insertId: 2 }];
            if (/a.role_id = 2/.test(sql)) return [[]];
            return [[{ person_id: 7, clan_id: 1, id: 7 }]];
        });
        const res = mockRes();
        await fund[method]({ ...req, body: { person_id: 7, amount: 1 } }, res);
        assert.equal(res.statusCode, 200);
        assert.equal(db.find(/INSERT INTO event_contributions/)[0].params[index], today);
    });
}
test('VN28 năm thống kê quỹ và nhóm chi theo năm Việt Nam', async (t) => {
    clock(t, newYear);
    const db = createMockDb(() => [[]]);
    await fund.getFundStats(req, mockRes());
    assert.deepEqual(db.find(/GROUP BY category, year/)[0].params, [1, 2027, 2026]);
    for (const q of db.find(/FROM event_costs/)) assert.match(q.sql, /UNIX_TIMESTAMP\(created_at\)/);
});
test('VN35 lọc năm khoản chi trong Excel', async () => {
    const db = createMockDb((sql, params) => {
        if (/INFORMATION_SCHEMA/.test(sql)) return [[...params[0], 'target_goal'].map(COLUMN_NAME => ({ COLUMN_NAME }))];
        if (/SELECT p.clan_id/.test(sql)) return [[{ clan_id: 1 }]];
        return [[]];
    });
    const res = mockRes();
    res.setHeader = res.type = res.send = () => {};
    await fund.exportFundExcel({ ...req, query: { year: '2027' } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(db.find(/FROM event_costs ex/)[0].sql, /UNIX_TIMESTAMP\(ex.created_at\)/);
});
test('VN29 tháng, quý, năm mặc định của tóm tắt quỹ', (t) => {
    clock(t, newYear);
    for (const period of ['month', 'quarter', 'year']) assert.equal(resolveRange({ period }, newYear).from, '2027-01-01');
});
test('VN30 số dư, tổng chi, nhóm chi, khoản lớn dùng biên nửa đêm Việt Nam', async () => {
    const db = createMockDb(() => [[]]);
    await loadFundAggregates(1, { from: today, to: today });
    const start = Date.parse('2026-10-14T17:00Z') / 1000;
    const queries = db.find(/FROM event_costs/);
    assert.equal(queries.length, 4);
    for (const [i, q] of queries.entries()) {
        assert.match(q.sql, /created_at < FROM_UNIXTIME\(\?\)/);
        assert.deepEqual(q.params.slice(0, 3), i === 1 ? [1, start] : [1, start, start + 86400]);
    }
});
test('VN31 chuỗi thời điểm có múi giờ trên lịch, giữ nguyên DATE', (t) => {
    clock(t);
    assert.equal(toIsoDate(now.toISOString()), today);
    assert.equal(toIsoDate('2026-10-14'), '2026-10-14');
    assert.equal(toIsoDate(new Date(2026, 9, 14)), '2026-10-14');
});
test('VN32 chuỗi thời điểm có múi giờ trong hồ sơ', (t) => {
    clock(t);
    assert.equal(fmtSqlDate(now.toUTCString()), today);
    assert.equal(fmtSqlDate(now.toISOString()), today);
    assert.equal(fmtSqlDate('2026-10-14'), '2026-10-14');
});
test('VN36 giờ nhập không có múi giờ vẫn là giờ địa phương của ngày ghi trên lịch', (t) => {
    clock(t);
    assert.equal(toIsoDate('2026-10-14T23:00:00'), '2026-10-14');
    assert.equal(toIsoDate('2026-10-14 23:00:00'), '2026-10-14');
    assert.equal(toIsoDate('2026-10-14T23:00:00+00:00'), today);
});
for (const moduleName of ['manager/task.service', 'member/memberRealtime.helpers']) {
    test('VN33 giờ hiện thông báo ' + moduleName, async (t) => {
        clock(t);
        let payload;
        const io = { to: () => ({ emit: (_, data) => { payload = data; } }) };
        const app = { locals: { io, onlineUsers: { 9: 'socket' } } };
        await require('../src/modules/' + moduleName).emitNotificationToAccount({ app }, 9, {});
        assert.equal(payload.time, now.toLocaleTimeString(undefined, { timeZone: 'Asia/Ho_Chi_Minh' }));
    });
}
test('VN34 giờ hiển thị trong thư mời, giữ nguyên thời hạn', async (t) => {
    clock(t);
    const mail = require('../src/shared/utils/email');
    t.mock.method(mail, 'isSmtpConfigured', () => true);
    const send = t.mock.method(mail, 'sendMail', async () => {});
    const path = require.resolve('../src/modules/invitations/invitation.controller');
    const saved = require.cache[path];
    delete require.cache[path];
    t.after(() => { if (saved) require.cache[path] = saved; else delete require.cache[path]; });
    let savedExpiry;
    createMockDb((sql, params) => {
        if (/FROM clans/.test(sql)) return [[{ id: 1 }]];
        if (/^UPDATE invitations/.test(sql)) return [{ affectedRows: 0 }];
        if (/^INSERT INTO invitations/.test(sql)) {
            savedExpiry = params.at(-1);
            return [{ affectedRows: 1, insertId: 1 }];
        }
        if (/FROM invitations WHERE id =/.test(sql)) {
            return [[{ status: 'pending', accepted_at: null, expires_at: savedExpiry }]];
        }
        return [[]];
    });
    const res = mockRes();
    await require(path).createInvitation({ ...req, body: { email: 'an@example.org', clan_id: 1, role: 'member' } }, res);
    assert.equal(res.statusCode, 201);
    const expires = res.body.invitation.expires_at;
    assert.equal(res.body.invitation.status, 'pending');
    assert.equal(expires.getTime(), savedExpiry.getTime());
    assert.ok(send.mock.calls[0].arguments[0].text.includes(expires.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })));
});
