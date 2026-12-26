// Schema hai route AI soạn sự kiện và trích xuất gia phả (tách khỏi schemas.js).
// Giới hạn cố ý rộng: controller tự cắt prompt và từng trường trước khi gửi AI, câu dài vẫn phải chạy như cũ.
const { validate, v } = require('./validate');

const text = (label, max = 255) => v.string({ max, label });
const nullableId = (label) => v.int({ min: 0, label });
const PROMPT_MAX = 100000;

const eventFormTask = v.object({
    title: text('tên công việc', 1000),
    description: text('mô tả', 65535),
    due_date: text('hạn hoàn thành', 40),
    status: text('trạng thái', 50),
});
const generateEventForm = validate({
    body: {
        mode: text('chế độ', 50),
        prompt: text('yêu cầu', PROMPT_MAX),
        requested_task_count: v.number({ label: 'số công việc' }),
        today: text('ngày hôm nay', 40),
        clan_id: nullableId('dòng họ'),
        current_event: v.object({
            title: text('tên sự kiện', 1000),
            start_date: text('ngày bắt đầu', 40),
            end_date: text('ngày kết thúc', 40),
            description: text('mô tả', 65535),
        }, { label: 'sự kiện hiện tại' }),
        existing_tasks: v.array(eventFormTask, { max: 2000, label: 'danh sách công việc' }),
    },
});
const extractGenealogy = validate({
    body: {
        prompt: text('mô tả gia đình', PROMPT_MAX),
        input_source: text('nguồn nhập', 50),
        clan_id: nullableId('dòng họ'),
    },
});

module.exports = { generateEventForm, extractGenealogy };
