// Sự kiện chung của dòng họ do thành viên thường tạo phải được trưởng họ duyệt mới hiện cho cả họ (quyết định 26/12/2026).
// DB giả giữ các dòng calendar_events trong bộ nhớ và lọc danh sách đúng như điều kiện của truy vấn thật.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { vietnamToday } = require('../src/shared/utils/vietnamDate');
const calendar = require('../src/modules/calendar/calendar.controller');
const approval = require('../src/modules/calendar/calendarApproval.controller');
const { resolveScope, requestedScopeOf } = require('../src/modules/calendar/calendarApproval');

const ROLE_IDS = { admin: 1, manager: 2, member: 3 };
const CLAN = 4;
const AUTHOR = 9;
const OTHER_MEMBER = 11;
const MANAGER = 20;
const CLAN_OF = { [AUTHOR]: CLAN, [OTHER_MEMBER]: CLAN, [MANAGER]: CLAN, 30: 8 };
const FAR = '2099-01-01';
const VISIBLE_SQL = "(COALESCE(e.visibility, 'global') = 'global' OR e.creator_account_id = ?)";
const INSERT_COLUMNS = /^INSERT INTO calendar_events \(([^)]+)\)/;

const baseRow = (extra) => ({
    id: 1, clan_id: CLAN, creator_account_id: AUTHOR, title: 'Họp họ', type: 'family', note: null, event_time: null,
    event_date: FAR, visibility: 'global', reminder_days: 1, person_id: null, repeat_yearly: 0, reminder_sent_at: null, ...extra,
});

// rows: các dòng calendar_events có sẵn. Lịch cũ không có approval_status (DB trước migration) phải được coi là đã duyệt.
function setupDb(rows = []) {
    const store = rows.map((row) => ({ ...row }));
    const byId = (id) => store.find((row) => Number(row.id) === Number(id));
    const pendingIn = (id, clanId) => store.find((row) => row.id === id && row.clan_id === clanId && row.approval_status === 'pending');
    const mock = createMockDb((sql, params) => {
        if (/^SHOW COLUMNS FROM calendar_events/.test(sql)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
        if (/^SHOW COLUMNS FROM notifications/.test(sql)) return [[{ Field: 'receiver_account_id' }]];
        if (/^INSERT INTO notifications/.test(sql)) return [{ insertId: 700 }];
        if (/^SELECT DISTINCT a\.id AS account_id/.test(sql)) return [[{ account_id: MANAGER }]];
        if (/FROM accounts a INNER JOIN people p/.test(sql)) return [[AUTHOR, OTHER_MEMBER, MANAGER].map((id) => ({ account_id: id, role_id: 3, person_id: id }))];
        if (/WHERE a\.id = \? AND a\.status = 'active'/.test(sql)) return [[{ account_id: params[0], person_id: params[0] }]];
        if (/FROM accounts a/.test(sql)) return [[{ account_id: params[0], clan_id: CLAN_OF[params[0]] }]];
        if (INSERT_COLUMNS.test(sql)) {
            const columns = INSERT_COLUMNS.exec(sql)[1].split(', ');
            const id = store.length + 1;
            store.push({ id, reminder_sent_at: null, ...Object.fromEntries(columns.map((column, index) => [column, params[index]])) });
            return [{ insertId: id }];
        }
        if (/^UPDATE calendar_events SET approval_status = \?, rejection_reason = \? WHERE id = \?/.test(sql)) {
            Object.assign(byId(params[2]), { approval_status: params[0], rejection_reason: params[1] });
            return [{ affectedRows: 1 }];
        }
        if (/^UPDATE calendar_events SET title/.test(sql)) {
            Object.assign(byId(params.at(-1)), { title: params[0], event_date: params[1], visibility: params[5] });
            return [{ affectedRows: 1 }];
        }
        if (/^UPDATE calendar_events SET visibility = 'global', approval_status = 'approved'/.test(sql)) {
            const row = pendingIn(params[0], params[1]);
            if (row) Object.assign(row, { visibility: 'global', approval_status: 'approved', rejection_reason: null, reminder_sent_at: null });
            return [{ affectedRows: row ? 1 : 0 }];
        }
        if (/^UPDATE calendar_events SET approval_status = 'rejected'/.test(sql)) {
            const row = pendingIn(params[1], params[2]);
            if (row) Object.assign(row, { approval_status: 'rejected', rejection_reason: params[0] });
            return [{ affectedRows: row ? 1 : 0 }];
        }
        if (/^UPDATE calendar_events SET reminder_sent_at = NOW\(\)/.test(sql)) {
            const row = byId(params[0]);
            const free = row && !row.reminder_sent_at;
            if (free) row.reminder_sent_at = new Date();
            return [{ affectedRows: free ? 1 : 0 }];
        }
        if (/^SELECT \* FROM calendar_events WHERE id = \? AND clan_id = \?/.test(sql)) {
            return [store.filter((row) => row.id === params[0] && row.clan_id === params[1]).map((row) => ({ ...row }))];
        }
        if (/^SELECT \* FROM calendar_events WHERE id = \?/.test(sql)) return [store.filter((row) => row.id === params[0]).map((row) => ({ ...row }))];
        if (/FROM calendar_events e/.test(sql) && /e\.approval_status = 'pending'/.test(sql)) {
            return [store.filter((row) => row.clan_id === params[0] && row.approval_status === 'pending')];
        }
        if (/FROM calendar_events e/.test(sql)) {
            assert.ok(sql.includes(VISIBLE_SQL), 'danh sách lịch chỉ lấy lịch chung hoặc lịch của chính người xem');
            return [store.filter((row) => row.clan_id === params[0] && (row.visibility === 'global' || row.creator_account_id === params.at(-1)))];
        }
        return [[]];
    });
    // Nhắc lịch ghi nhiều người trong một câu INSERT (nhiều bộ dấu hỏi): tách lại thành từng người.
    const rowsOf = ({ sql, params }) => {
        const count = (sql.match(/\(\?[?, ]*\)/g) || [null]).length;
        const width = params.length / count;
        return Array.from({ length: count }, (_, index) => params.slice(index * width, (index + 1) * width));
    };
    const notices = (type) => mock.find(/^INSERT INTO notifications/).flatMap(rowsOf).filter((params) => !type || params[2] === type)
        .map((params) => ({ to: params[0], type: params[2], title: params[3], message: params[4] }));
    return { mock, store, notices };
}

async function call(handler, { role = 'member', userId = AUTHOR, params = {}, body = {}, query = {} } = {}) {
    const emits = [];
    const io = { to: (room) => ({ emit: (name, data) => emits.push({ room, name, action: data.action }) }) };
    const res = mockRes();
    const locals = { io, emitToAccount: (id, name, data) => emits.push({ room: `account_${id}`, name, action: data.action || data.type }) };
    await handler({ user: { id: userId, role_id: ROLE_IDS[role] }, params, body, query, app: { locals } }, res);
    return { status: res.statusCode, body: res.body, emits };
}
const listTitles = async (userId, role = 'member') => (await call(calendar.listEvents, { userId, role, query: { from: '2098-12-01', to: '2099-01-31' } }))
    .body.events.map((event) => event.title);
const createGlobal = (extra = {}) => call(calendar.createEvent, { body: { title: 'Giỗ tổ', date: FAR, visibility: 'global', ...extra } });

test('phạm vi ghi vào DB: thành viên xin lịch chung thì chờ duyệt và lưu như lịch riêng; quản lý, quản trị hiện ngay', () => {
    assert.deepEqual(resolveScope({ id: 9, role_id: 3 }, 'global'), { visibility: 'personal', approval_status: 'pending' });
    assert.deepEqual(resolveScope({ id: 9, role_id: 3 }, 'personal'), { visibility: 'personal', approval_status: 'approved' });
    for (const roleId of [1, 2]) {
        assert.deepEqual(resolveScope({ id: 9, role_id: roleId }, 'global'), { visibility: 'global', approval_status: 'approved' });
    }
    assert.equal(requestedScopeOf({ visibility: 'personal', approval_status: 'pending' }), 'global');
    assert.equal(requestedScopeOf({ visibility: 'personal', approval_status: 'rejected' }), 'personal');
    assert.equal(requestedScopeOf({ visibility: 'global' }), 'global');
});

test('thành viên tạo sự kiện chung: chờ duyệt, chỉ người tạo thấy, quản lý được báo, không phát cho cả họ', async () => {
    const { store, notices } = setupDb();
    const { status, body, emits } = await createGlobal();

    assert.equal(status, 201);
    assert.equal(body.event.approval_status, 'pending');
    assert.match(body.message, /chờ trưởng họ duyệt/);
    assert.deepEqual([store[0].visibility, store[0].approval_status], ['personal', 'pending']);
    assert.deepEqual(emits.filter((emit) => emit.name === 'calendar_updated').map((emit) => emit.room), [`account_${AUTHOR}`]);
    assert.deepEqual(emits.filter((emit) => emit.name === 'pending_approval_changed').map((emit) => emit.room), [`account_${MANAGER}`]);
    assert.deepEqual(notices().map((notice) => [notice.to, notice.type]), [[MANAGER, 'calendar_event_pending']]);

    assert.deepEqual(await listTitles(AUTHOR), ['Giỗ tổ']);
    assert.deepEqual(await listTitles(OTHER_MEMBER), []);
    assert.deepEqual(await listTitles(MANAGER, 'manager'), [], 'quản lý xem ở danh sách chờ duyệt, không lẫn vào lịch chung');
});

test('quản lý thấy danh sách chờ duyệt của dòng họ mình; quản lý họ khác không thấy và không duyệt được', async () => {
    const { store } = setupDb();
    await createGlobal();

    const own = await call(approval.listPendingEvents, { role: 'manager', userId: MANAGER });
    assert.deepEqual(own.body.events.map((event) => [event.title, event.approval_status, event.can_review]), [['Giỗ tổ', 'pending', true]]);
    const foreign = await call(approval.listPendingEvents, { role: 'manager', userId: 30 });
    assert.deepEqual(foreign.body.events, []);
    const denied = await call(approval.approveEvent, { role: 'manager', userId: 30, params: { id: '1' } });
    assert.equal(denied.status, 404);
    assert.equal(store[0].approval_status, 'pending');

    // Người tạo rút lại (xóa) sự kiện đang chờ: quản lý được báo để khung chờ duyệt tải lại.
    const removed = await call(calendar.deleteEvent, { params: { id: '1' } });
    assert.deepEqual(removed.emits.filter((emit) => emit.name === 'pending_approval_changed').map((emit) => [emit.room, emit.action]), [[`account_${MANAGER}`, 'deleted']]);
});

test('quản lý duyệt: sự kiện thành lịch chung, cả họ thấy, người tạo nhận thông báo kết quả', async () => {
    const { store, notices } = setupDb();
    await createGlobal();
    const { status, body, emits } = await call(approval.approveEvent, { role: 'manager', userId: MANAGER, params: { id: '1' } });

    assert.equal(status, 200);
    assert.deepEqual([body.event.visibility, body.event.approval_status], ['global', 'approved']);
    assert.deepEqual([store[0].visibility, store[0].approval_status], ['global', 'approved']);
    assert.deepEqual(await listTitles(OTHER_MEMBER), ['Giỗ tổ']);
    assert.ok(emits.some((emit) => emit.room === `clan_${CLAN}` && emit.name === 'calendar_updated'));
    assert.deepEqual(notices('approval_result').map((notice) => [notice.to, notice.title]), [[AUTHOR, 'Sự kiện chung đã được duyệt']]);

    const again = await call(approval.approveEvent, { role: 'manager', userId: MANAGER, params: { id: '1' } });
    assert.equal(again.status, 404, 'đã duyệt rồi thì không còn là sự kiện chờ duyệt');
});

test('nhắc lịch: lúc chờ duyệt chỉ nhắc người tạo, duyệt xong mới nhắc cả họ', async () => {
    const { notices } = setupDb();
    await createGlobal({ date: vietnamToday(), reminder_days: 0 });
    assert.deepEqual(notices('calendar_reminder').map((notice) => notice.to), [AUTHOR]);

    await call(approval.approveEvent, { role: 'manager', userId: MANAGER, params: { id: '1' } });
    assert.deepEqual(notices('calendar_reminder').map((notice) => notice.to), [AUTHOR, AUTHOR, OTHER_MEMBER, MANAGER]);
});

test('quản lý từ chối kèm lý do: vẫn chỉ người tạo thấy, người tạo nhận lý do', async () => {
    const { store, notices } = setupDb();
    await createGlobal();
    const { status } = await call(approval.rejectEvent, { role: 'manager', userId: MANAGER, params: { id: '1' }, body: { reason: 'Trùng ngày giỗ tổ' } });

    assert.equal(status, 200);
    assert.deepEqual([store[0].visibility, store[0].approval_status, store[0].rejection_reason], ['personal', 'rejected', 'Trùng ngày giỗ tổ']);
    assert.deepEqual(await listTitles(OTHER_MEMBER), []);
    const mine = (await call(calendar.listEvents, { query: { from: '2098-12-01', to: '2099-01-31' } })).body.events[0];
    assert.deepEqual([mine.approval_status, mine.rejection_reason], ['rejected', 'Trùng ngày giỗ tổ']);
    const [notice] = notices('approval_result');
    assert.deepEqual([notice.to, notice.title], [AUTHOR, 'Sự kiện chung bị từ chối']);
    assert.match(notice.message, /Trùng ngày giỗ tổ/);
});

test('quản lý, quản trị tạo sự kiện chung: hiện ngay cho cả họ, không qua duyệt', async () => {
    for (const role of ['manager', 'admin']) {
        const { mock, store, notices } = setupDb();
        const { body, emits } = await call(calendar.createEvent, { role, userId: MANAGER, body: { title: 'Họp họ', date: FAR, visibility: 'global' } });
        assert.deepEqual([store[0].visibility, body.event.approval_status], ['global', 'approved'], role);
        assert.equal(mock.find(/SET approval_status/).length, 0, role);
        assert.deepEqual(emits.map((emit) => emit.room), [`clan_${CLAN}`], role);
        assert.deepEqual(notices(), [], role);
        assert.deepEqual(await listTitles(OTHER_MEMBER), ['Họp họ'], role);
    }
});

test('lịch cá nhân của thành viên: như cũ, không chờ duyệt, không báo quản lý', async () => {
    const { mock, store, notices } = setupDb();
    const { body } = await call(calendar.createEvent, { body: { title: 'Khám răng', date: FAR, visibility: 'personal' } });
    assert.deepEqual([store[0].visibility, body.event.approval_status], ['personal', 'approved']);
    assert.equal(body.message, 'Đã tạo lịch quan trọng.');
    assert.equal(mock.find(/SET approval_status/).length, 0);
    assert.deepEqual(notices(), []);
    assert.deepEqual((await call(approval.listPendingEvents, { role: 'manager', userId: MANAGER })).body.events, []);
});

test('thành viên sửa sự kiện chung đã duyệt của mình: về lại chờ duyệt, người khác không còn thấy; lịch cũ thiếu cột là đã duyệt', async () => {
    const { store } = setupDb([baseRow()]);
    assert.deepEqual(await listTitles(OTHER_MEMBER), ['Họp họ']);

    const { status, body } = await call(calendar.updateEvent, { params: { id: '1' }, body: { title: 'Họp họ (đổi giờ)' } });
    assert.equal(status, 200);
    assert.equal(body.event.approval_status, 'pending');
    assert.deepEqual([store[0].visibility, store[0].approval_status], ['personal', 'pending']);
    assert.deepEqual(await listTitles(OTHER_MEMBER), []);

    // Sửa tiếp khi đang chờ duyệt mà không gửi phạm vi: vẫn là yêu cầu lịch chung, không âm thầm thành lịch riêng.
    await call(calendar.updateEvent, { params: { id: '1' }, body: { title: 'Họp họ (đổi lần hai)' } });
    assert.deepEqual([store[0].visibility, store[0].approval_status], ['personal', 'pending']);
});

test('quản lý sửa sự kiện chung đã duyệt của thành viên: vẫn hiện, không quay lại chờ duyệt', async () => {
    const { mock, store } = setupDb([baseRow({ approval_status: 'approved' })]);
    const { status } = await call(calendar.updateEvent, { role: 'manager', userId: MANAGER, params: { id: '1' }, body: { title: 'Họp họ cuối năm' } });
    assert.equal(status, 200);
    assert.deepEqual([store[0].visibility, store[0].approval_status], ['global', 'approved']);
    assert.equal(mock.find(/SET approval_status/).length, 0);
});

test('thành viên khác không sửa, không xóa được sự kiện chung của người tạo, kể cả khi đang chờ duyệt', async () => {
    for (const row of [baseRow({ approval_status: 'approved' }), baseRow({ visibility: 'personal', approval_status: 'pending' })]) {
        const { store } = setupDb([row]);
        for (const handler of [calendar.updateEvent, calendar.deleteEvent]) {
            const { status } = await call(handler, { userId: OTHER_MEMBER, params: { id: '1' }, body: { title: 'Đổi' } });
            assert.equal(status, 403);
        }
        assert.equal(store[0].title, 'Họp họ');
    }
});

test('quản trị duyệt theo ID; đã nêu clan_id mà sự kiện thuộc họ khác thì 404, không duyệt nhầm', async () => {
    const { store } = setupDb();
    await createGlobal();
    for (const handler of [approval.approveEvent, approval.rejectEvent]) {
        const wrong = await call(handler, { role: 'admin', userId: 1, params: { id: '1' }, query: { clan_id: '8' }, body: { reason: 'x' } });
        assert.equal(wrong.status, 404, JSON.stringify(wrong.body));
        assert.equal(store[0].approval_status, 'pending');
    }
    const right = await call(approval.approveEvent, { role: 'admin', userId: 1, params: { id: '1' }, query: { clan_id: String(CLAN) } });
    assert.equal(right.status, 200, JSON.stringify(right.body));
    assert.equal(store[0].approval_status, 'approved');

    const second = setupDb();
    await createGlobal();
    assert.equal((await call(approval.approveEvent, { role: 'admin', userId: 1, params: { id: '1' } })).status, 200);
    assert.equal(second.store[0].approval_status, 'approved');
});
