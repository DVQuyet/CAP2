const { parseOptionalPositiveInt } = require('./common.service');
const { ensureTaskTables } = require('./task.service');
const { getManagerClanId } = require('./managerClan.service');
const { isManager } = require('../../config/permissions');
const { success, failure } = require('./managerOperation.service');
const { notifyTask } = require('./notification.service');
const repository = require('./assignedTask.repository');

async function getAssignedTasks(user, query) {
    await ensureTaskTables();
    const manager = isManager(user);
    let clanId;
    if (manager) {
        clanId = await getManagerClanId(user.id);
        if (clanId == null) {
            return failure(404, "Không xác định được clan của manager");
        }
    } else {
        clanId = Number(query.clan_id);
    }
    const eventId = Number(query.event_id || query.eventId);
    const [results] = await repository.listTasks(manager, clanId, eventId);
    return success(results);
}

async function updateAssignedTask(conn, user, params, body, query, getIo, release) {
    const title = String(body.title || '').trim();
    const description = String(body.description ?? '').trim();
    const dueDate = String(body.due_date ?? '').trim().slice(0, 10) || null;
    if (!title) return failure(400, 'Tên công việc không được để trống');
    return changeTask(conn, user, params.id, body.clan_id || query.clan_id, getIo, release, { title, description, dueDate });
}

async function deleteAssignedTask(conn, user, params, body, query, getIo, release) {
    return changeTask(conn, user, params.id, body?.clan_id || query.clan_id, getIo, release, null);
}

async function changeTask(conn, user, id, requestedClan, getIo, release, changes) {
    await ensureTaskTables();
    const taskId = parseOptionalPositiveInt(id);
    if (!taskId) return failure(400, 'ID công việc không hợp lệ');

    await conn.beginTransaction();
    const clanId = isManager(user) ? await getManagerClanId(user.id, conn) : parseOptionalPositiveInt(requestedClan);
    if (isManager(user) && clanId == null) {
        await conn.rollback();
        return failure(404, 'Không xác định được dòng họ của người quản lý');
    }
    const [[task]] = await repository.findTaskForUpdate(conn, taskId, clanId);
    if (!task) {
        await conn.rollback();
        return failure(404, 'Không tìm thấy công việc trong phạm vi quản lý');
    }
    const [assignees] = await repository.listAssigneesForUpdate(conn, taskId);
    if (changes) await repository.updateTask(conn, task, changes);
    else await repository.deleteTask(conn, task);
    await conn.commit();
    release();

    const notice = changes ? {
        type: 'task_updated', title: 'Công việc được cập nhật',
        message: `Công việc "${changes.title}" đã được chỉnh sửa.`,
        linkUrl: `/user/tasks?taskId=${taskId}`,
        task: { title: changes.title, description: changes.description, due_date: changes.dueDate,
            status: 'assigned', action: 'updated' },
    } : {
        type: 'task_deleted', title: 'Công việc đã bị xóa',
        message: `Công việc "${task.title}" đã được xóa khỏi danh sách được giao.`,
        linkUrl: '/user/tasks', task: { title: task.title, action: 'deleted' },
    };
    let count = 0;
    for (const { member_account_id: accountId } of assignees) {
        if (await notifyTask({ ...notice, accountId, taskId, eventId: task.event_id, getIo })) count++;
    }
    const message = changes ? 'Đã cập nhật công việc' : 'Đã xóa công việc';
    return success({ success: true, message, notified_count: count });
}

async function completeTask(user, assignmentId) {
    await ensureTaskTables();
    if (!Number.isSafeInteger(assignmentId) || assignmentId <= 0) return failure(400, 'ID công việc không hợp lệ');
    const manager = isManager(user);
    const clanId = manager ? await getManagerClanId(user.id) : null;
    if (manager && clanId == null) return failure(404, 'Không xác định được dòng họ của người quản lý');
    const [result] = await repository.completeAssignment(assignmentId, manager ? user.id : null, clanId);
    if (!result.affectedRows) return failure(404, 'Không tìm thấy công việc');
    return success({ success: true, message: 'Đã xác nhận hoàn thành công việc!' });
}

module.exports = { getAssignedTasks, updateAssignedTask, deleteAssignedTask, completeTask };
