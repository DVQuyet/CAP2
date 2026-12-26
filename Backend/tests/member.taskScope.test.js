// Việc được giao: chỉ thấy và làm việc của dòng họ hiện tại, không lộ email người giao, trạng thái không quay lùi.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { getAssignedTasks, updateTaskStatus } = require('../src/modules/member/memberTask.controller');
const { getDashboard } = require('../src/modules/member/memberDashboard.controller');

// Tài khoản 70 được giao việc ở họ 7 (việc 1), rồi chuyển sang họ 3 và được giao việc 2.
function setup() {
    const state = seedTwoClans(createSqliteDb());
    state.insert('events', { id: 1, clan_id: 7, title: 'Giỗ tổ họ 7', description: 'kín họ 7' }, { id: 2, clan_id: 3, title: 'Họp họ 3', description: 'họ 3' });
    state.insert('manager_tasks', { id: 1, manager_account_id: 77, clan_id: 7, title: 'Việc họ 7', event_id: 1 },
        { id: 2, manager_account_id: 20, clan_id: 3, title: 'Việc họ 3', event_id: 2 });
    state.insert('manager_task_assignments', { id: 1, task_id: 1, member_account_id: 70, member_person_id: 170 },
        { id: 2, task_id: 2, member_account_id: 70, member_person_id: 170 });
    state.sqlite.exec('UPDATE people SET clan_id = 3 WHERE id = 170; UPDATE account_clans SET clan_id = 3 WHERE account_id = 70');
    return state;
}
const tasksOf = async (state) => (await call(state, getAssignedTasks, 70)).body.tasks;

test('người đã chuyển họ chỉ thấy việc của họ hiện tại, không đọc được sự kiện họ cũ', async () => {
    const state = setup();
    assert.deepEqual((await tasksOf(state)).map((row) => row.title), ['Việc họ 3']);
    state.sqlite.exec('UPDATE people SET clan_id = NULL WHERE id = 170; DELETE FROM account_clans WHERE account_id = 70');
    assert.deepEqual(await tasksOf(state), [], 'không còn thuộc họ nào thì không còn việc');
});

test('việc cũ chưa ghi dòng họ: lấy họ của sự kiện, rồi của người giao', async () => {
    const state = setup();
    state.sqlite.exec('UPDATE manager_tasks SET clan_id = NULL; UPDATE manager_tasks SET event_id = NULL WHERE id = 2');
    assert.deepEqual((await tasksOf(state)).map((row) => row.title), ['Việc họ 3']);
});

test('việc gắn nhầm sự kiện của họ khác thì không trả nội dung sự kiện đó', async () => {
    const state = setup();
    state.sqlite.exec('UPDATE manager_tasks SET event_id = 1 WHERE id = 2');
    const [task] = await tasksOf(state);
    assert.deepEqual([task.title, task.event_title, task.event_description], ['Việc họ 3', null, null]);
});

test('người giao chưa có tên: trả nhãn chung, không trả email', async () => {
    const state = setup();
    state.sqlite.exec('UPDATE accounts SET person_id = NULL WHERE id = 20');
    const res = await call(state, getAssignedTasks, 70);
    assert.equal(res.body.tasks[0].manager_name, 'Quản lý dòng họ');
    assert.doesNotMatch(JSON.stringify(res.body), /@/);
});

test('trang tổng quan lọc việc bằng đúng câu truy vấn của trang công việc', async () => {
    const mock = createMockDb((sql) => {
        if (/AS account_email/.test(sql)) return [[{ account_id: 70, clan_id: 3, person_id: 170, role_id: 3 }]];
        if (/FROM manager_task_assignments/.test(sql)) return [[{ id: 2, title: 'Việc họ 3' }]];
    });
    const req = { user: { id: 70, role_id: 3 }, headers: {}, query: {}, body: {} };
    const dashboard = mockRes();
    await getDashboard(req, dashboard);
    assert.equal(dashboard.statusCode, 200, JSON.stringify(dashboard.body));
    assert.deepEqual(dashboard.body.assignedTasks.map((task) => task.id), [2]);
    await getAssignedTasks(req, mockRes());
    const [fromDashboard, fromTasks] = mock.find(/SELECT .*FROM manager_task_assignments/);
    assert.deepEqual(fromDashboard, fromTasks);
    assert.deepEqual(fromTasks.params, [70, 3]);
});

test('không cập nhật được việc ở họ cũ; người giao ở họ khác không nhận tin', async () => {
    const state = setup();
    const events = [];
    const old = await call(state, updateTaskStatus, 70, { params: { id: 1 }, body: { status: 'completed' }, events });
    assert.equal(old.statusCode, 404);

    // Quản lý 20 đã sang họ 7: không báo tên và việc của họ 3 cho người này nữa.
    state.sqlite.exec('UPDATE people SET clan_id = 7 WHERE id = 120');
    const res = await call(state, updateTaskStatus, 70, { params: { id: 2 }, body: { status: 'completed' }, events });
    assert.equal(res.statusCode, 200);
    assert.deepEqual([events, state.all('SELECT * FROM notifications')], [[], []]);
    assert.deepEqual(state.all('SELECT id, status FROM manager_task_assignments').map((row) => row.status), ['assigned', 'completed']);
});

test('hai cập nhật cùng lúc: "đã xong" ghi trước thì "đang làm" ghi sau không kéo lùi trạng thái', async () => {
    const state = setup();
    // Yêu cầu "đang làm" đã đọc xong trạng thái cũ thì yêu cầu "đã xong" chen vào.
    state.before = async (sql) => {
        if (!/^UPDATE manager_task_assignments/.test(sql)) return;
        state.before = null;
        await call(state, updateTaskStatus, 70, { params: { id: 2 }, body: { status: 'completed' } });
    };
    const res = await call(state, updateTaskStatus, 70, { params: { id: 2 }, body: { status: 'in_progress' } });
    assert.match(res.body.message, /đã hoàn thành trước đó/);
    const [row] = state.all('SELECT status, completed_at FROM manager_task_assignments WHERE id = 2');
    assert.equal(row.status, 'completed');
    assert.ok(row.completed_at);
    assert.equal(state.all('SELECT * FROM notifications').length, 1);
});
