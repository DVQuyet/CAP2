const { createNotification, parseOptionalPositiveInt } = require('./common.service');
const { ensureTaskTables } = require('./task.service');
const { getManagerClanId } = require('./managerClan.service');
const { isManager } = require('../../config/permissions');
const { success, failure } = require('./managerOperation.service');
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

async function updateAssignedTask(conn, user, params, body, query, getIo) {
    await ensureTaskTables();
    const taskId = parseOptionalPositiveInt(params.id);
    if (!taskId) return failure(400, 'ID công việc không hợp lệ');

    const title = String(body.title || '').trim();
    const description = body.description == null ? '' : String(body.description).trim();
    const dueDate = body.due_date == null || String(body.due_date).trim() === '' ? null : String(body.due_date).slice(0, 10);
    const clanIdFromBody = parseOptionalPositiveInt(body.clan_id || query.clan_id);

    if (!title) return failure(400, 'Tên công việc không được để trống');
    let clanId = clanIdFromBody;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId == null) return failure(404, 'Không xác định được clan của manager');
    }
    const [tasks] = await repository.findTaskForUpdate(conn, taskId, clanId);
    const task = tasks[0];
    if (!task) return failure(404, 'Không tìm thấy công việc trong phạm vi quản lý');

    const [assignees] = await repository.listAssigneesForUpdate(conn, taskId);
    await conn.beginTransaction();
    await repository.updateTask(conn, taskId, title, description, dueDate);

    for (const assignee of assignees) {
        await createNotification({
            accountId: assignee.member_account_id,
            type: 'task_updated',
            title: 'Công việc được cập nhật',
            message: `Công việc "${title}" đã được chỉnh sửa.`,
            data: {
                task_id: taskId,
                event_id: task.event_id,
                link_url: `/user/tasks?taskId=${taskId}`,
            },
            connection: conn,
        });
    }

    await conn.commit();
    emitTaskUpdate(getIo(), assignees, task, taskId, { title, description, dueDate });
    return success({ success: true, message: 'Đã cập nhật công việc', notified_count: assignees.length });
}

function emitTaskUpdate(io, assignees, task, taskId, { title, description, dueDate }) {
    if (io) {
        for (const assignee of assignees) {
            const payload = {
                id: `task-updated-${taskId}-${assignee.member_account_id}-${Date.now()}`,
                type: 'task_updated',
                title: 'Công việc được cập nhật',
                message: `Công việc "${title}" đã được chỉnh sửa.`,
                link_url: `/user/tasks?taskId=${taskId}`,
                is_read: 0,
                created_at: new Date().toISOString(),
                task_id: taskId,
                event_id: task.event_id,
            };
            io.to(`account_${assignee.member_account_id}`).emit('new_notification', payload);
            io.to(`account_${assignee.member_account_id}`).emit('task_assigned', {
                task_id: taskId,
                event_id: task.event_id,
                title,
                description,
                due_date: dueDate,
                status: 'assigned',
                action: 'updated',
            });
        }
    }
}

async function deleteAssignedTask(conn, user, params, body, query, getIo) {
    await ensureTaskTables();
    const taskId = parseOptionalPositiveInt(params.id);
    if (!taskId) return failure(400, 'ID công việc không hợp lệ');

    let clanId = parseOptionalPositiveInt(body?.clan_id || query.clan_id);
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId == null) return failure(404, 'Không xác định được clan của manager');
    }
    const [tasks] = await repository.findTaskForDelete(conn, taskId, clanId);
    const task = tasks[0];
    if (!task) return failure(404, 'Không tìm thấy công việc trong phạm vi quản lý');

    const [assignees] = await repository.listAssigneesForDelete(conn, taskId);

    await conn.beginTransaction();
    for (const assignee of assignees) {
        await createNotification({
            accountId: assignee.member_account_id,
            type: 'task_deleted',
            title: 'Công việc đã bị xóa',
            message: `Công việc "${task.title}" đã được xóa khỏi danh sách được giao.`,
            data: {
                task_id: taskId,
                event_id: task.event_id,
                link_url: '/user/tasks',
            },
            connection: conn,
        });
    }
    await repository.deleteTask(conn, taskId);
    await conn.commit();
    emitTaskDeletion(getIo(), assignees, task, taskId);
    return success({ success: true, message: 'Đã xóa công việc', notified_count: assignees.length });
}

function emitTaskDeletion(io, assignees, task, taskId) {
    if (io) {
        for (const assignee of assignees) {
            const payload = {
                id: `task-deleted-${taskId}-${assignee.member_account_id}-${Date.now()}`,
                type: 'task_deleted',
                title: 'Công việc đã bị xóa',
                message: `Công việc "${task.title}" đã được xóa khỏi danh sách được giao.`,
                link_url: '/user/tasks',
                is_read: 0,
                created_at: new Date().toISOString(),
                task_id: taskId,
                event_id: task.event_id,
            };
            io.to(`account_${assignee.member_account_id}`).emit('new_notification', payload);
            io.to(`account_${assignee.member_account_id}`).emit('task_assigned', {
                task_id: taskId,
                event_id: task.event_id,
                title: task.title,
                action: 'deleted',
            });
        }
    }
}

async function completeTask(user, assignmentId) {
    await ensureTaskTables();
    if (!Number.isFinite(assignmentId)) {
        return failure(400, "ID công việc không hợp lệ");
    }
    const manager = isManager(user);
    const [rows] = await repository.findAssignment(assignmentId, manager, manager ? user.id : undefined);
    if (!rows.length) {
        return failure(404, "Không tìm thấy công việc");
    }
    await repository.completeAssignment(assignmentId);
    return success({ success: true, message: "Đã xác nhận hoàn thành công việc!" });
}

module.exports = { getAssignedTasks, updateAssignedTask, deleteAssignedTask, completeTask };
