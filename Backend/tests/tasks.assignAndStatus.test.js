// Giao việc hàng loạt phải ghi thật (commit) trước khi báo cho thành viên; hoàn thành việc chỉ báo manager một lần.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const db = require('../src/config/db');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { bulkAssignTasks } = require('../src/modules/manager/eventTask.controller');
const { updateTaskStatus } = require('../src/modules/member/memberTask.controller');

// Kết nối giả có transaction thật: dòng INSERT chỉ vào `committed` khi gọi commit.
const setupBulk = ({ failOn = null } = {}) => {
    const log = [];
    const committed = [];
    let pending = [];
    let nextId = 100;
    const mock = createMockDb((sql) => {
        if (/^INSERT INTO notifications/.test(sql)) {
            log.push('NOTIFY');
            if (failOn === 'notifications') throw new Error('lỗi ghi thông báo');
            return [{ insertId: 1 }];
        }
        return [[]];
    });
    db.getConnection = async () => ({
        query: async (sql) => {
            const text = String(sql).replace(/\s+/g, ' ').trim();
            if (/FROM accounts a INNER JOIN people p/.test(text)) {
                return [[{ account_id: 5, person_id: 50, email: 'a@b.c', status: 'active', clan_id: 1 }]];
            }
            if (/SELECT p\.clan_id FROM accounts a/.test(text)) return [[{ clan_id: 1 }]];
            const table = text.match(/^INSERT INTO (\w+)/)?.[1];
            if (table) {
                if (failOn === table) throw new Error('lỗi ghi');
                pending.push(table);
                nextId += 1;
                return [{ insertId: nextId }];
            }
            return [[]];
        },
        beginTransaction: async () => { log.push('BEGIN'); },
        commit: async () => { log.push('COMMIT'); committed.push(...pending); pending = []; },
        rollback: async () => { log.push('ROLLBACK'); pending = []; },
        release: () => { log.push('RELEASE'); },
    });
    const io = { to: () => ({ emit: (name) => log.push(`SOCKET ${name}`) }) };
    const req = {
        user: { id: 9, role: 'manager', role_id: 2 },
        body: { tasks: [{ title: 'Dọn nhà thờ', member_account_ids: [5] }, { title: 'Mua hoa', member_account_ids: [5] }] },
        app: { locals: { io } },
    };
    return { log, committed, mock, req };
};

test('bulkAssignTasks: công việc được commit, trả kết nối, rồi mới phát socket và ghi thông báo', async () => {
    const { log, committed, req } = setupBulk();
    const res = mockRes();
    await bulkAssignTasks(req, res);
    assert.strictEqual(res.statusCode, 201);
    assert.deepStrictEqual(committed, ['manager_tasks', 'manager_task_assignments', 'manager_tasks', 'manager_task_assignments']);
    assert.deepStrictEqual(log.slice(0, 3), ['BEGIN', 'COMMIT', 'RELEASE']);
    assert.strictEqual(log.filter((item) => item === 'SOCKET task_assigned').length, 2);
    assert.strictEqual(log.filter((item) => item === 'NOTIFY').length, 2);
    assert.strictEqual(log.filter((item) => item === 'RELEASE').length, 1, 'chỉ trả kết nối một lần');
});

test('bulkAssignTasks: lỗi giữa chừng thì rollback, không báo cho ai, trả kết nối', async () => {
    const { log, committed, req } = setupBulk({ failOn: 'manager_task_assignments' });
    const res = mockRes();
    await bulkAssignTasks(req, res);
    assert.strictEqual(res.statusCode, 500);
    assert.deepStrictEqual(committed, []);
    assert.deepStrictEqual(log, ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('bulkAssignTasks: đã ghi xong mà lỗi thông báo thì vẫn trả 201 (tránh người dùng giao lại lần nữa)', async () => {
    const { log, committed, req } = setupBulk({ failOn: 'notifications' });
    const res = mockRes();
    await bulkAssignTasks(req, res);
    assert.strictEqual(res.statusCode, 201);
    assert.strictEqual(committed.length, 4);
    assert.ok(!log.includes('ROLLBACK'));
});

test('bulkAssignTasks: dữ liệu sai trả 400 và vẫn trả kết nối', async () => {
    const { log, req } = setupBulk();
    const res = mockRes();
    await bulkAssignTasks({ ...req, body: { tasks: [] } }, res);
    assert.strictEqual(res.statusCode, 400);
    assert.deepStrictEqual(log, ['RELEASE']);
});

const runStatus = async (status, { raced = false, failNotification = false } = {}) => {
    const emitted = [];
    const mock = createMockDb((sql, params) => {
        if (/FROM manager_task_assignments a INNER JOIN manager_tasks t/.test(sql)) {
            return [[{ id: 7, status: 'assigned', member_account_id: 5, member_person_id: 50, task_id: 3, title: 'Dọn nhà thờ', manager_account_id: 9 }]];
        }
        if (/FROM accounts/.test(sql)) return [[{ account_id: params[0], id: params[0], display_name: 'Đinh Văn A', clan_id: 1 }]];
        if (/^UPDATE manager_task_assignments/.test(sql)) return [{ affectedRows: raced && /status <> 'completed'/.test(sql) ? 0 : 1 }];
        if (/^SHOW COLUMNS FROM notifications/.test(sql)) return [[{ Field: 'receiver_account_id' }]];
        if (/^INSERT INTO notifications/.test(sql)) {
            if (failNotification) throw new Error('lỗi ghi thông báo');
            return [{ insertId: 1 }];
        }
        return [[]];
    });
    const io = { to: (room) => ({ emit: (name) => emitted.push(`${room} ${name}`) }) };
    const res = mockRes();
    await updateTaskStatus({ params: { id: '7' }, body: { status }, user: { id: 5 }, app: { locals: { io, onlineUsers: { 9: 'sock9' } } } }, res);
    assert.strictEqual(res.statusCode, 200);
    return { emitted, notifications: mock.find(/^INSERT INTO notifications/).length, body: res.body };
};

test('updateTaskStatus: quản lý vừa xác nhận xong thì không kéo việc về "đang làm" và không báo gì', async () => {
    const { emitted, notifications, body } = await runStatus('in_progress', { raced: true });
    assert.match(body.message, /đã hoàn thành trước đó/);
    assert.deepStrictEqual([emitted, notifications], [[], 0]);
});

test('updateTaskStatus: đã ghi trạng thái mà lỗi lưu thông báo thì vẫn trả 200', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { emitted } = await runStatus('completed', { failNotification: true });
    assert.ok(emitted.includes('account_9 task_status_updated'));
});

test('updateTaskStatus: hoàn thành thì manager nhận đúng một thông báo và một sự kiện socket mỗi loại', async () => {
    const { emitted, notifications } = await runStatus('completed');
    assert.strictEqual(notifications, 1);
    assert.strictEqual(emitted.filter((e) => e === 'account_9 task_status_updated').length, 1);
    assert.strictEqual(emitted.filter((e) => /new_notification/.test(e)).length, 1);
});

test('updateTaskStatus: đang làm thì chỉ phát trạng thái, không ghi thông báo', async () => {
    const { emitted, notifications } = await runStatus('in_progress');
    assert.strictEqual(notifications, 0);
    assert.deepStrictEqual(emitted, ['account_9 task_status_updated']);
});
