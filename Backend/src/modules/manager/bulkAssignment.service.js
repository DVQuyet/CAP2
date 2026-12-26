const { db, createNotification, parseOptionalPositiveInt } = require('./common.service');
const { can, isManager } = require('../../config/permissions');
const { getManagerClanId } = require('./managerClan.service');
const { created, failure } = require('./managerOperation.service');
const assignments = require('./taskAssignment.repository');
const { ensureTaskTables, sendTaskAssignmentEmail } = require('./task.service');

function parseBulkAssignment(user, input) {
    const managerAccountId = user?.id || user?.account_id;

    if (!managerAccountId) {
        return failure(401, 'Bạn cần đăng nhập để giao việc');
    }

    if (!can(user, 'clan.manage')) {
        return failure(403, 'Bạn không có quyền giao việc');
    }

    const body = input || {};
    const eventId = parseOptionalPositiveInt(body.event_id ?? body.eventId);
    const tasks = Array.isArray(body.tasks) ? body.tasks : [];

    if (!tasks.length) {
        return failure(400, 'Danh sách công việc không được để trống');
    }

    if (tasks.length > 50) {
        return failure(400, 'Không được giao quá 50 công việc trong một lần');
    }

    const normalizedTasks = tasks.map(normalizeTask);

    const invalidTitleTask = normalizedTasks.find((task) => !task.title);
    if (invalidTitleTask) {
        return failure(400, `Công việc thứ ${invalidTitleTask.index + 1} thiếu tiêu đề`);
    }

    const invalidAssigneeTask = normalizedTasks.find((task) => !task.assigneeIds.length);
    if (invalidAssigneeTask) {
        return failure(400, `Công việc "${invalidAssigneeTask.title}" chưa chọn người được giao`);
    }
    return { body, managerAccountId, eventId, normalizedTasks };
}

function normalizeTask(task, index) {
    const title = String(task?.title || '').trim();
    const description = task?.description == null ? '' : String(task.description).trim();
    const dueDate = task?.due_date || task?.dueDate || null;

    const memberAccountIds = Array.isArray(task?.member_account_ids)
        ? task.member_account_ids
        : Array.isArray(task?.member_ids)
            ? task.member_ids
            : [];

    const assigneeIds = [
        ...new Set(
            memberAccountIds
                .map((id) => Number(id))
                .filter((id) => Number.isFinite(id) && id > 0)
        ),
    ];

    return {
        index,
        title,
        description,
        dueDate,
        assigneeIds,
    };
}

async function resolveBulkClan(connection, user, { body, managerAccountId, eventId }) {
    let eventRow = null;
    let clanId = null;

    if (eventId) {
        const [eventRows] = await assignments.findBulkEvent(connection, eventId);
        eventRow = eventRows[0] || null;

        if (!eventRow) {
            return failure(404, 'Không tìm thấy sự kiện');
        }

        clanId = eventRow.clan_id || null;
    }

    if (isManager(user)) {
        const managerClanId = await getManagerClanId(managerAccountId);

        if (managerClanId == null) {
            return failure(404, 'Không xác định được dòng họ của manager');
        }

        if (clanId != null && Number(clanId) !== Number(managerClanId)) {
            return failure(403, 'Manager chỉ được giao việc trong sự kiện thuộc dòng họ của mình');
        }

        clanId = managerClanId;
    }

    if (!clanId) {
        const requestedClanId = parseOptionalPositiveInt(body.clan_id);

        if (requestedClanId) {
            clanId = requestedClanId;
        }
    }

    if (!clanId) {
        const [managerRows] = await assignments.findManagerClan(connection, managerAccountId);
        clanId = managerRows[0]?.clan_id || null;
    }

    if (!clanId) {
        return failure(400, 'Không xác định được dòng họ để giao việc');
    }
    return { clanId, eventRow };
}

async function loadBulkAssignees(connection, normalizedTasks, clanId) {
    const allAssigneeIds = [
        ...new Set(
            normalizedTasks.flatMap((task) => task.assigneeIds)
        ),
    ];
    const [memberRows] = await assignments.findBulkAssignees(connection, allAssigneeIds);
    if (memberRows.length !== allAssigneeIds.length) {
        return failure(400, 'Một hoặc nhiều tài khoản được phân công không tồn tại, chưa active, chưa liên kết hồ sơ hoặc đã mất');
    }

    const memberByAccountId = new Map(
        memberRows.map((member) => [Number(member.account_id), member])
    );

    const invalidClanMember = memberRows.find(
        (member) => Number(member.clan_id) !== Number(clanId)
    );

    if (invalidClanMember) {
        return failure(403, 'Không thể giao việc cho thành viên ngoài dòng họ');
    }
    return { memberByAccountId };
}

async function insertBulkTasks(connection, { normalizedTasks, managerAccountId, eventId }, clanId, memberByAccountId) {
    const createdTasks = [];
    const notificationJobs = [];

    for (const task of normalizedTasks) {
        const [taskResult] = await assignments.insertBulkTask(connection, managerAccountId, clanId, task, eventId);
        const taskId = taskResult.insertId;

        createdTasks.push({
            id: taskId,
            title: task.title,
            description: task.description,
            due_date: task.dueDate || null,
            event_id: eventId || null,
            assignee_ids: task.assigneeIds,
        });

        for (const accountId of task.assigneeIds) {
            const member = memberByAccountId.get(Number(accountId));
            await assignments.insertBulkAssignment(connection, taskId, member);

            notificationJobs.push({
                member,
                taskId,
                title: task.title,
                description: task.description,
                dueDate: task.dueDate || null,
            });
        }
    }
    return { createdTasks, notificationJobs };
}

async function notifyAssignees(notificationJobs, eventId, io, emitNotification) {
    for (const job of notificationJobs) {
        // Việc đã ghi: lỗi thông báo chỉ ghi log, không trả 500 khiến người dùng giao lại lần nữa.
        await createNotification({
            accountId: job.member.account_id,
            type: 'task_assigned',
            title: 'Bạn có công việc mới',
            message: `Bạn được phân công công việc: ${job.title}`,
            data: { link_url: `/user/tasks?taskId=${job.taskId}` },
        }).catch((error) => console.error('bulkAssignTasks notification error:', error));

        await emitNotification(job.member.account_id, {
            type: 'task_assigned',
            title: 'Bạn có công việc mới',
            message: `Bạn được phân công công việc: ${job.title}`,
            link_url: `/user/tasks?taskId=${job.taskId}`,
            is_read: 0,
            created_at: new Date().toISOString(),
            task_id: job.taskId,
            event_id: eventId || null,
        });

        if (io) {
            io.to(`account_${job.member.account_id}`).emit('task_assigned', {
                task_id: job.taskId,
                event_id: eventId || null,
                title: job.title,
                description: job.description,
                due_date: job.dueDate || null,
                status: 'assigned',
                assigned_at: new Date().toISOString(),
            });
        }
    }
}

async function emailAssignees(notificationJobs, eventRow) {
    const emailSummary = {
        sent: 0,
        skipped: 0,
        failed: 0,
    };

    for (const job of notificationJobs) {
        try {
            const mailResult = await sendTaskAssignmentEmail({
                member: job.member,
                title: job.title,
                description: job.description,
                dueDate: job.dueDate,
                eventTitle: eventRow?.title || null,
                taskId: job.taskId,
            });

            if (mailResult.sent) {
                emailSummary.sent += 1;
            } else if (mailResult.skipped) {
                emailSummary.skipped += 1;
            }
        } catch (mailError) {
            emailSummary.failed += 1;
            console.error('bulkAssignTasks email error:', {
                taskId: job.taskId,
                accountId: job.member.account_id,
                error: mailError.message,
            });
        }
    }
    return emailSummary;
}

async function bulkAssignTasks(connection, releaseOnce, user, body, getIo, emitNotification) {
    await ensureTaskTables();
    const input = parseBulkAssignment(user, body);
    if (input.status) return input;

    const scope = await resolveBulkClan(connection, user, input);
    if (scope.status) return scope;
    const { eventRow, clanId } = scope;
    const { normalizedTasks, eventId } = input;
    const targets = await loadBulkAssignees(connection, normalizedTasks, clanId);
    if (targets.status) return targets;

    await connection.beginTransaction();
    const { createdTasks, notificationJobs } = await insertBulkTasks(connection, input, clanId, targets.memberByAccountId);
    await connection.commit();
    releaseOnce(); // Gửi mail có thể lâu, không giữ kết nối.

    await notifyAssignees(notificationJobs, eventId, getIo(), emitNotification);
    const emailSummary = await emailAssignees(notificationJobs, eventRow);

    return created({
        success: true,
        message: 'Đã giao danh sách công việc thành công',
        event_id: eventId || null,
        created_count: createdTasks.length,
        assignment_count: notificationJobs.length,
        tasks: createdTasks,
        email: emailSummary,
    });
}

// Giao hàng loạt trả kết nối trước khi gửi thông báo, không rollback sau khi đã trả.
async function withBulkAssignmentConnection(run, onError) {
    const connection = await db.getConnection();
    let released = false;
    const releaseOnce = () => {
        if (!released) connection.release();
        released = true;
    };

    try {
        return await run(connection, releaseOnce);
    } catch (error) {
        if (!released) await connection.rollback().catch(() => {});
        return onError(error);
    } finally {
        releaseOnce();
    }
}

module.exports = { bulkAssignTasks, withBulkAssignmentConnection };
