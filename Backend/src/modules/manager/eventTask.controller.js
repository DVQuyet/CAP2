const events = require('./managerEvent.service');
const tasks = require('./assignedTask.service');
const assignment = require('./taskAssignment.service');
const bulk = require('./bulkAssignment.service');
const { withManagerConnection } = require('./managerOperation.service');
const { enqueueClanAboutManagerEventNotification } = require('./event.service');
const { emitNotificationToAccount } = require('./task.service');

function send(res, { status, body }) {
    return status ? res.status(status).json(body) : res.json(body);
}

async function getManagerEvents(req, res) {
    try {
        const result = await events.getManagerEvents(req.user, req.query);
        return send(res, result);
    } catch (error) {
        console.error('getManagerEvents error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi lấy danh sách sự kiện' });
    }
}

async function createManagerEvent(req, res) {
    try {
        const result = await events.createManagerEvent(req.user, req.body,
            payload => enqueueClanAboutManagerEventNotification(req, payload));
        return send(res, result);
    } catch (error) {
        console.error('createManagerEvent error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi tạo sự kiện' });
    }
}

async function updateManagerEvent(req, res) {
    try {
        const result = await events.updateManagerEvent(req.user, req.params, req.body, req.query);
        return send(res, result);
    } catch (error) {
        console.error('updateManagerEvent error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi cập nhật sự kiện' });
    }
}

async function deleteManagerEvent(req, res) {
    return withManagerConnection(async conn => {
        const result = await events.deleteManagerEvent(conn, req.user, req.params, req.query, req.body);
        return send(res, result);
    }, error => {
        console.error('deleteManagerEvent error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi xóa sự kiện' });
    });
}

const createTaskForEvent = async(req, res) => {
    req.body.event_id = req.params.eventId;
    return assignTask(req, res);
};

async function assignTask(req, res) {
    return withManagerConnection(async conn => {
        const result = await assignment.assignTask(conn, req.user, req.body, () => {
            const io = req.app?.locals?.io;
            if (!io) console.warn('⚠️ Không tìm thấy req.app.locals.io trong assignTask');
            return io;
        });
        return send(res, result);
    }, error => {
        console.error('assignTask error:', error);

        return res.status(error.status || 500).json({
            success: false,
            message: 'Không thể giao việc',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined,
        });
    });
}

async function bulkAssignTasks(req, res) {
    return bulk.withBulkAssignmentConnection(async (conn, releaseOnce) => {
        const result = await bulk.bulkAssignTasks(conn, releaseOnce, req.user, req.body,
            () => req.app?.locals?.io, (id, payload) => emitNotificationToAccount(req, id, payload));
        return send(res, result);
    }, error => {
        console.error('bulkAssignTasks error:', error);

        return res.status(error.status || 500).json({
            success: false,
            message: (error.status && error.message) || 'Không thể giao danh sách công việc',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined,
        });
    });
}

async function getAssignedTasks(req, res) {
    try {
        const result = await tasks.getAssignedTasks(req.user, req.query);
        if (result.status) return send(res, result);
        res.json(result.body);
    } catch (error) {
        console.error('getAssignedTasks error:', error);
        res.status(500).json({ success: false, message: "Lỗi lấy danh sách công việc" });
    }
}

async function updateAssignedTask(req, res) {
    return withManagerConnection(async conn => {
        const result = await tasks.updateAssignedTask(conn, req.user, req.params, req.body, req.query,
            () => req.app?.locals?.io);
        return send(res, result);
    }, error => {
        console.error('updateAssignedTask error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi cập nhật công việc' });
    });
}

async function deleteAssignedTask(req, res) {
    return withManagerConnection(async conn => {
        const result = await tasks.deleteAssignedTask(conn, req.user, req.params, req.body, req.query,
            () => req.app?.locals?.io);
        return send(res, result);
    }, error => {
        console.error('deleteAssignedTask error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi xóa công việc' });
    });
}

async function completeTask(req, res) {
    const assignmentId = parseInt(req.params.id);
    try {
        const result = await tasks.completeTask(req.user, assignmentId);
        if (result.status) return send(res, result);
        res.json(result.body);
    } catch (error) {
        console.error('completeTask error:', error);
        res.status(500).json({ success: false, message: "Lỗi cập nhật công việc" });
    }
}

module.exports = {
    getManagerEvents,
    createManagerEvent,
    updateManagerEvent,
    deleteManagerEvent,
    createTaskForEvent,
    assignTask,
    bulkAssignTasks,
    getAssignedTasks,
    updateAssignedTask,
    deleteAssignedTask,
    completeTask,
};
