process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const manager = require('../src/modules/manager/eventTask.controller');
const events = require('../src/modules/manager/event.service');

const user = { id: 4, role_id: 2, clan_id: 7 };
const task = { title: 'Họp họ', member_account_ids: [8, 9] };
const request = () => ({
    user, params: { id: '5' }, query: {}, body: { ...task, tasks: [task] },
    app: { locals: { onlineUsers: { 8: 's8', 9: 's9' } } },
});
function fixture(t, options = {}) {
    const log = t.mock.method(console, 'error', () => {});
    const rows = [8, 9].map(id => ({
        account_id: id, member_account_id: id, person_id: id + 10, clan_id: 7,
    }));
    const mock = createMockDb((sql, params) => {
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/FROM accounts a INNER JOIN people/.test(sql)) return [options.members || rows];
        if (/^SELECT .*FROM manager_task_assignments.*JOIN manager_tasks/.test(sql)) return [[{ id: 5 }]];
        if (/^SELECT .*FROM manager_task_assignments/.test(sql)) return [rows];
        if (/^SELECT .*FROM manager_tasks t|^SELECT .*FROM events WHERE/.test(sql)) {
            return [options.missing ? [] : [{ id: 5, clan_id: 7, title: task.title }]];
        }
        if (/^INSERT INTO notifications/.test(sql) && options.notify && params[0] === 8) throw Error('thông báo');
        if (/^INSERT INTO manager_tasks /.test(sql) && options.write) throw options.write;
        if (/^UPDATE manager_task_assignments/.test(sql)) {
            const scoped = /t\.clan_id = \?/.test(sql) && params.includes(7);
            // Việc trong họ nhưng do quản lý khác giao: điều kiện theo người giao sẽ không trúng.
            if (options.otherManager && /t\.manager_account_id/.test(sql)) return [{ affectedRows: 0 }];
            return [{ affectedRows: scoped && options.otherClan ? 0 : 1 }];
        }
        if (/^(INSERT|UPDATE|DELETE)/.test(sql)) return [{ insertId: 5, affectedRows: 1 }];
    });
    const getConnection = db.getConnection;
    db.getConnection = async () => {
        const conn = await getConnection();
        conn.release = () => mock.calls.push({ sql: 'RELEASE' });
        if (options.commit) conn.commit = async () => { throw Error('commit'); };
        return conn;
    };
    const req = request();
    req.app.locals.io = { to: room => ({ emit: name => {
        mock.calls.push({ sql: 'SOCKET ' + room + ' ' + name });
        if (options.socket && /8$/.test(room)) throw Error('socket');
    } }) };
    return { ...mock, log, req, res: mockRes() };
}

for (const name of ['assignTask', 'updateAssignedTask', 'deleteAssignedTask', 'bulkAssignTasks']) {
    const status = name.includes('AssignTasks') || name === 'assignTask' ? 201 : 200;
    if (name !== 'bulkAssignTasks') {
        test(name + ' không thông báo khi commit lỗi', async t => {
            const f = fixture(t, { commit: true });
            await manager[name](f.req, f.res);
            assert.equal(f.res.statusCode, 500);
            assert.deepEqual(f.find(/ROLLBACK|RELEASE|^INSERT INTO notifications|SOCKET/).map(c => c.sql),
                ['ROLLBACK', 'RELEASE']);
        });
    }

    test(name + ' trả kết nối trước khi báo, lỗi ghi và socket không chặn người sau', async t => {
        const f = fixture(t, { notify: true, socket: true });
        await manager[name](f.req, f.res);
        assert.equal(f.res.statusCode, status);
        assert.equal(f.find(/ROLLBACK/).length, 0);
        assert.deepEqual(f.find(/COMMIT|RELEASE|^INSERT INTO notifications/).map(c => c.params?.[0] || c.sql),
            ['COMMIT', 'RELEASE', 8, 9]);
        assert.ok(f.find(/^SOCKET account_9 task_assigned/).length);
        assert.ok(f.log.mock.callCount() >= 2);
        if (status === 200) assert.equal(f.res.body.notified_count, 1);
    });
}

test('sự kiện tiếp tục phát cho người sau khi socket đầu tiên lỗi', async t => {
    const f = fixture(t, { socket: true });
    await events.notifyClanAboutManagerEvent(f.req, { clanId: 7, eventId: 4, title: task.title });
    assert.equal(f.find(/^SOCKET account_9 notification/).length, 1);
    assert.equal(f.log.mock.callCount(), 1);
});

for (const name of ['assignTask', 'bulkAssignTasks']) {
    test(name + ' khóa sự kiện và thành viên trong transaction', async t => {
        const f = fixture(t);
        f.req.body.event_id = 5;
        await manager[name](f.req, f.res);
        assert.equal(f.res.statusCode, 201);
        const reads = f.find(/FROM events WHERE|FROM accounts a INNER JOIN people/);
        assert.equal(reads.length, 2);
        for (const read of reads) {
            assert.ok(f.calls.indexOf(f.find(/^BEGIN/)[0]) < f.calls.indexOf(read));
            assert.match(read.sql, /FOR UPDATE|FOR SHARE/);
            const [managerLock] = f.find(/^SELECT p.clan_id FROM accounts .*FOR UPDATE/);
            assert.ok(managerLock && f.calls.indexOf(managerLock) < f.calls.indexOf(read));
        }
    });

    test(name + ' giấu lỗi nội bộ kể cả khi lỗi có status và đang phát triển', async t => {
        const before = process.env.NODE_ENV;
        t.after(() => { process.env.NODE_ENV = before; });
        process.env.NODE_ENV = 'development';
        const f = fixture(t, { write: Object.assign(Error('chi tiết SQL'), { status: 503 }) });
        await manager[name](f.req, f.res);
        assert.equal(f.res.statusCode, 503);
        assert.doesNotMatch(JSON.stringify(f.res.body), /chi tiết SQL/);
        assert.equal(f.find(/ROLLBACK/).length, 1);
    });

    test(name + ' xử lý được lỗi lấy kết nối', async t => {
        const f = fixture(t);
        db.getConnection = async () => { throw Error('pool'); };
        await manager[name](f.req, f.res);
        assert.equal(f.res.statusCode, 500);
        assert.doesNotMatch(JSON.stringify(f.res.body), /pool/);
    });
}

for (const name of ['updateAssignedTask', 'deleteAssignedTask', 'deleteManagerEvent']) {
    test(name + ' khóa theo mã và dòng họ, rollback khi bản ghi không còn', async t => {
        const f = fixture(t, { missing: true });
        await manager[name](f.req, f.res);
        assert.equal(f.res.statusCode, 404);
        const reads = f.find(/FROM manager_tasks t|FROM events WHERE/);
        assert.deepEqual(reads[0].params, [5, 7]);
        assert.match(reads[0].sql, /clan_id = \?.*FOR UPDATE/);
        assert.deepEqual(f.find(/BEGIN|ROLLBACK|RELEASE|COMMIT/).map(c => c.sql), ['BEGIN', 'ROLLBACK', 'RELEASE']);
    });
}

for (const [label, clan] of [['không có dòng họ', null], ['thuộc họ cũ của quản lý', 11]]) {
    test('giao việc đơn từ chối người ' + label, async t => {
        const f = fixture(t, { members: [8, 9].map(account_id => ({ account_id, clan_id: clan })) });
        f.req.user = { ...user, clan_id: 11 };
        await manager.assignTask(f.req, f.res);
        assert.equal(f.res.statusCode, 403);
        assert.equal(f.find(/^INSERT INTO manager_tasks/).length, 0);
        assert.equal(f.find(/^ROLLBACK/).length, 1);
    });
}

test('giao nhiều việc sai dòng họ thì nhả khóa', async t => {
    const f = fixture(t, { members: [8, 9].map(account_id => ({ account_id, clan_id: 11 })) });
    await manager.bulkAssignTasks(f.req, f.res);
    assert.equal(f.res.statusCode, 403);
    assert.deepEqual(f.find(/BEGIN|ROLLBACK|RELEASE/).map(c => c.sql), ['BEGIN', 'ROLLBACK', 'RELEASE']);
});

test('xác nhận hoàn thành không thể sửa việc đã giao ở họ cũ', async t => {
    const f = fixture(t, { otherClan: true });
    await manager.completeTask(f.req, f.res);
    assert.equal(f.res.statusCode, 404);
    assert.equal(f.find(/^SELECT .*FROM manager_task_assignments/).length, 0);
});

test('quản lý xác nhận hoàn thành được việc trong họ do quản lý khác giao', async t => {
    const f = fixture(t, { otherManager: true });
    await manager.completeTask(f.req, f.res);
    assert.equal(f.res.statusCode, 200, JSON.stringify(f.res.body));
    assert.ok(f.find(/^UPDATE manager_task_assignments/)[0].params.includes(7));
});

test('xác nhận hoàn thành nhiều lần giữ mốc hoàn thành đầu tiên', async t => {
    const f = fixture(t);
    await manager.completeTask(f.req, f.res);
    assert.equal(f.res.statusCode, 200);
    assert.match(f.find(/^UPDATE manager_task_assignments/)[0].sql, /COALESCE\(a.completed_at, CURRENT_TIMESTAMP\)/);
});
