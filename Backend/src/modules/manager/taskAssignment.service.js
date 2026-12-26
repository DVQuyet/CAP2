const { createNotification } = require('./common.service');
const { can, isManager } = require('../../config/permissions');
const { getManagerClanId } = require('./managerClan.service');
const { created, failure } = require('./managerOperation.service');
const assignments = require('./taskAssignment.repository');
const { sendTaskAssignmentEmail } = require('./task.service');

function parseAssignment(user, body) {
    const managerAccountId = user?.account_id || user?.id;

    if (!managerAccountId) {
        return failure(401, 'Bạn cần đăng nhập để giao việc');
    }

    if (!can(user, 'clan.manage')) {
        return failure(403, 'Bạn không có quyền giao việc');
    }

    const {
        event_id,
        title,
        description,
        due_date,
        member_account_ids,
    } = body || {};

    const trimmedTitle = String(title || '').trim();
    const trimmedDescription = String(description || '').trim();

    if (!trimmedTitle) {
        return failure(400, 'Tiêu đề công việc là bắt buộc');
    }

    const rawAssigneeIds = Array.isArray(member_account_ids)
        ? member_account_ids
        : Array.isArray(body.member_ids)
            ? body.member_ids
            : Array.isArray(body.assigned_member_ids)
                ? body.assigned_member_ids
                : [];

    const assigneeIds = [
        ...new Set(
            rawAssigneeIds
                .map((id) => Number(id))
                .filter((id) => Number.isFinite(id) && id > 0)
        ),
    ];

    if (!assigneeIds.length) {
        return failure(400, 'Vui lòng chọn ít nhất một thành viên được phân công');
    }

    const normalizedEventId = event_id ? Number(event_id) : null;

    if (event_id && !Number.isFinite(normalizedEventId)) {
        return failure(400, 'event_id không hợp lệ');
    }
    return { managerAccountId, assigneeIds, trimmedTitle, trimmedDescription, normalizedEventId, due_date };
}

async function loadAssignmentTargets(connection, user, { managerAccountId, normalizedEventId, assigneeIds }) {
    let eventRow = null;
    let clanId = user?.clan_id || null;

    if (normalizedEventId) {
        const [eventRows] = await assignments.findEvent(connection, normalizedEventId);
        eventRow = eventRows[0] || null;

        if (!eventRow) {
            await connection.rollback();
            return failure(404, 'Không tìm thấy sự kiện');
        }

        // Manager chỉ được giao việc cho sự kiện của dòng họ mình.
        if (isManager(user)) {
            const ownClanId = await getManagerClanId(managerAccountId);
            if (ownClanId == null || Number(eventRow.clan_id) !== Number(ownClanId)) {
                await connection.rollback();
                return failure(403, 'Bạn không có quyền giao việc cho sự kiện của dòng họ khác');
            }
        }

        clanId = eventRow.clan_id || clanId;
    }

    if (!clanId) {
        const [managerRows] = await assignments.findManagerClan(connection, managerAccountId);
        clanId = managerRows[0]?.clan_id || null;
    }

    if (!clanId) {
        await connection.rollback();
        return failure(400, 'Không xác định được dòng họ để giao việc');
    }

    const [memberRows] = await assignments.findAssignees(connection, assigneeIds);
    if (memberRows.length !== assigneeIds.length) {
        await connection.rollback();
        return failure(400, 'Một hoặc nhiều tài khoản được phân công không tồn tại, chưa active hoặc đã mất');
    }

    const invalidMember = memberRows.find((member) => member.clan_id && member.clan_id !== clanId);

    if (invalidMember) {
        await connection.rollback();
        return failure(403, 'Không thể giao việc cho thành viên ngoài dòng họ');
    }
    return { clanId, eventRow, memberRows };
}

function emitAssignments(io, memberRows, taskId, { trimmedTitle, trimmedDescription, normalizedEventId, due_date }) {
    if (io) {
        for (const member of memberRows) {
            const notificationPayload = {
                id: `task-assigned-${taskId}-${member.account_id}`,
                type: 'task_assigned',
                title: 'Bạn có công việc mới',
                message: `Bạn được phân công công việc: ${trimmedTitle}`,
                link_url: `/user/tasks?taskId=${taskId}`,
                is_read: 0,
                created_at: new Date().toISOString(),
                task_id: taskId,
                event_id: normalizedEventId,
            };

            io.to(`account_${member.account_id}`).emit('new_notification', notificationPayload);

            io.to(`account_${member.account_id}`).emit('task_assigned', {
                task_id: taskId,
                event_id: normalizedEventId,
                title: trimmedTitle,
                description: trimmedDescription,
                due_date: due_date || null,
                status: 'assigned',
                assigned_at: new Date().toISOString(),
            });
        }
    }
}

async function emailAssignees(memberRows, taskId, eventRow, { trimmedTitle, trimmedDescription, due_date }) {
    const emailSummary = {
        sent: 0,
        skipped: 0,
        failed: 0,
    };

    for (const member of memberRows) {
        try {
            const mailResult = await sendTaskAssignmentEmail({
                member,
                title: trimmedTitle,
                description: trimmedDescription,
                dueDate: due_date,
                eventTitle: eventRow?.title || null,
                taskId,
            });

            if (mailResult.sent) {
                emailSummary.sent += 1;
            } else if (mailResult.skipped) {
                emailSummary.skipped += 1;
            }
        } catch (mailError) {
            emailSummary.failed += 1;
            console.error('sendTaskAssignmentEmail error:', {
                taskId,
                accountId: member.account_id,
                error: mailError.message,
            });
        }
    }
    return emailSummary;
}

async function assignTask(connection, user, body, getIo) {
    const task = parseAssignment(user, body);
    if (task.status) return task;

    await connection.beginTransaction();
    const targets = await loadAssignmentTargets(connection, user, task);
    if (targets.status) return targets;
    const { clanId, eventRow, memberRows } = targets;
    const { managerAccountId, trimmedTitle, normalizedEventId } = task;
    const [taskResult] = await assignments.insertTask(connection, managerAccountId, clanId, task);
    const taskId = taskResult.insertId;

    for (const member of memberRows) {
        await assignments.insertAssignment(connection, taskId, member);
        await createNotification({
            accountId: member.account_id,
            type: 'task_assigned',
            title: 'Bạn có công việc mới',
            message: `Bạn được phân công công việc: ${trimmedTitle}`,
            data: {
                task_id: taskId,
                event_id: normalizedEventId,
                link_url: `/user/tasks?taskId=${taskId}`,
            },
            connection,
        });
    }

    await connection.commit();
    emitAssignments(getIo(), memberRows, taskId, task);
    const emailSummary = await emailAssignees(memberRows, taskId, eventRow, task);

    return created({
        success: true,
        message: 'Đã giao việc thành công',
        task_id: taskId,
        assigned_count: memberRows.length,
        email: emailSummary,
    });
}

module.exports = { assignTask };
