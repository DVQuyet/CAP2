const { createNotification } = require('./common.service');

// Chỉ gọi sau khi dữ liệu chính đã commit. Lỗi một kênh không chặn các kênh hoặc người nhận khác.
async function tryDelivery(channel, send) {
    try {
        return await send();
    } catch (error) {
        console.error('[manager] Lỗi gửi ' + channel, error);
        return null;
    }
}

async function notifyTask({ accountId, taskId, eventId, type, title, message, linkUrl, task, getIo, emitNotification }) {
    const data = { task_id: taskId, event_id: eventId, link_url: linkUrl };
    const notice = { type, title, message };
    const id = await tryDelivery('thông báo', () => createNotification({ accountId, ...notice, data }));
    const room = 'account_' + accountId;
    const payload = { ...notice, ...data, is_read: 0, created_at: new Date().toISOString() };
    await tryDelivery('thông báo qua socket', () => {
        if (emitNotification) return emitNotification(accountId, payload);
        const suffix = type === 'task_assigned' ? '' : '-' + Date.now();
        payload.id = type.replace('_', '-') + '-' + taskId + '-' + accountId + suffix;
        return getIo()?.to(room).emit('new_notification', payload);
    });
    await tryDelivery('công việc qua socket', () => getIo()?.to(room).emit('task_assigned', {
        task_id: taskId, event_id: eventId, ...task,
    }));
    return id != null;
}

async function notifyAssignment(member, taskId, eventId, { title, description, dueDate }, getIo, emitNotification) {
    return notifyTask({
        accountId: member.account_id, taskId, eventId, getIo, emitNotification,
        type: 'task_assigned',
        title: 'Bạn có công việc mới',
        message: `Bạn được phân công công việc: ${title}`,
        linkUrl: `/user/tasks?taskId=${taskId}`,
        task: { title, description, due_date: dueDate || null, status: 'assigned', assigned_at: new Date().toISOString() },
    });
}

module.exports = { tryDelivery, notifyTask, notifyAssignment };
