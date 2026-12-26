// Schema giao việc, sửa việc và cập nhật trạng thái công việc.
const { validate, v } = require('../validate');
const { nullableId } = require('./fields');

// ---- Công việc (task) ----
const taskText = {
    description: v.string({ max: 5000, label: 'mô tả' }),
    due_date: v.string({ max: 40, label: 'hạn hoàn thành' }),
};
const assignTask = validate({
    body: {
        title: v.string({ required: true, max: 255, label: 'tiêu đề', message: 'Tiêu đề công việc là bắt buộc' }),
        ...taskText,
        event_id: nullableId('sự kiện'),
        member_account_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
    },
});
const createEventTask = validate({
    params: { eventId: v.id({ label: 'event_id', message: 'event_id không hợp lệ' }) },
    body: {
        title: v.string({ required: true, max: 255, label: 'tiêu đề', message: 'Tiêu đề công việc là bắt buộc' }),
        ...taskText,
        member_account_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
    },
});
const bulkAssignTasks = validate({
    body: {
        event_id: nullableId('sự kiện'),
        tasks: v.array(
            v.object({
                title: v.string({ max: 255, label: 'tiêu đề' }),
                ...taskText,
                member_account_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
                member_ids: v.ids({ max: 1000, label: 'danh sách thành viên' }),
            }),
            { max: 50, label: 'danh sách công việc', message: 'Không được giao quá 50 công việc trong một lần' }
        ),
    },
});
const updateAssignedTask = validate({
    params: { id: v.id({ label: 'ID công việc', message: 'ID công việc không hợp lệ' }) },
    body: {
        title: v.string({ required: true, max: 255, label: 'tên công việc', message: 'Tên công việc không được để trống' }),
        ...taskText,
        clan_id: nullableId('dòng họ'),
    },
});
const taskIdParam = validate({
    params: { id: v.id({ label: 'ID công việc', message: 'ID công việc không hợp lệ' }) },
});
const updateTaskStatus = validate({
    params: { id: v.id({ label: 'ID công việc', message: 'ID công việc không hợp lệ' }) },
    body: { status: v.enum(['in_progress', 'completed'], { required: true, label: 'trạng thái', message: 'Trạng thái không hợp lệ' }) },
});

module.exports = {
    assignTask, createEventTask, bulkAssignTasks, updateAssignedTask, taskIdParam, updateTaskStatus,
};
