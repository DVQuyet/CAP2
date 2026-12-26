const { vietnamToday } = require('../../shared/utils/vietnamDate');
const { normalizeText, validIsoDate } = require('./aiInput');

const MAX_EXISTING_TASKS = 50;

const VALID_EVENT_MODES = new Set(['event_create', 'task_create']);

function normalizeEventMode(value) {
    return VALID_EVENT_MODES.has(value) ? value : 'event_create';
}

function fallbackEventForm(body = {}) {
    const mode = normalizeEventMode(body.mode);
    const today = validIsoDate(body.today) || vietnamToday();
    const taskCount = Number.isFinite(Number(body.requested_task_count))
        ? Math.min(Math.max(Math.round(Number(body.requested_task_count)), 1), 20)
        : 5;
    const currentEvent = body.current_event && typeof body.current_event === 'object' ? body.current_event : {};
    const prompt = normalizeText(body.prompt, 180) || 'Sự kiện dòng họ';
    const eventTitle = normalizeText(currentEvent.title, 120) || prompt.replace(/\.$/, '');

    return {
        status: 'success',
        mode,
        event: mode === 'task_create'
            ? currentEvent
            : {
                title: eventTitle,
                event_date: today,
                start_date: today,
                end_date: today,
                description: prompt,
            },
        manager_tasks: Array.from({ length: taskCount }, (_, index) => ({
            title: `Chuẩn bị hạng mục ${index + 1}`,
            description: `Kiểm tra và phân công công việc ${index + 1} cho sự kiện.`,
            due_date: today,
            suggested_role: 'manager',
            status: 'assigned',
        })),
    };
}

function normalizeEventFormResult(result, body) {
    const fallback = fallbackEventForm(body);
    const data = result && typeof result === 'object' ? result : {};
    const mode = normalizeEventMode(data.mode || body.mode);
    const rawEvent = data.event && typeof data.event === 'object' ? data.event : {};
    const rawTasks = Array.isArray(data.manager_tasks) ? data.manager_tasks : [];
    const taskLimit = Number.isFinite(Number(body.requested_task_count))
        ? Math.min(Math.max(Math.round(Number(body.requested_task_count)), 1), 20)
        : 20;

    const event = {
        ...fallback.event,
        title: normalizeText(rawEvent.title, 160) || fallback.event.title,
        event_date: validIsoDate(rawEvent.event_date) || fallback.event.event_date,
        start_date: validIsoDate(rawEvent.start_date) || validIsoDate(rawEvent.event_date) || fallback.event.start_date,
        end_date: validIsoDate(rawEvent.end_date) || validIsoDate(rawEvent.start_date) || validIsoDate(rawEvent.event_date) || fallback.event.end_date,
        description: normalizeText(rawEvent.description, 1000) || fallback.event.description,
    };

    const managerTasks = rawTasks
        .filter((task) => task && typeof task === 'object')
        .map((task, index) => ({
            title: normalizeText(task.title, 160) || `Chuẩn bị hạng mục ${index + 1}`,
            description: normalizeText(task.description, 1200) || '',
            due_date: validIsoDate(task.due_date) || event.start_date,
            suggested_role: normalizeText(task.suggested_role, 80) || 'manager',
            status: normalizeText(task.status, 40) || 'assigned',
        }))
        .filter((task) => task.title)
        .slice(0, taskLimit);

    return {
        status: data.status === 'unsupported' ? 'unsupported' : 'success',
        mode,
        event,
        manager_tasks: managerTasks.length ? managerTasks : fallback.manager_tasks.slice(0, taskLimit),
    };
}

function pickEventFields(event) {
    if (!event || typeof event !== 'object') return null;
    return {
        title: normalizeText(event.title, 160),
        start_date: validIsoDate(event.start_date),
        end_date: validIsoDate(event.end_date),
        description: normalizeText(event.description, 1000),
    };
}

// Chỉ gửi cho LLM những trường cần thiết, có giới hạn độ dài, thay vì toàn bộ dữ liệu đầu vào.
function buildEventAiPayload(body, prompt) {
    const existingTasks = Array.isArray(body.existing_tasks) ? body.existing_tasks : [];
    return {
        mode: normalizeEventMode(body.mode),
        prompt,
        today: validIsoDate(body.today) || vietnamToday(),
        requested_task_count: body.requested_task_count,
        current_event: pickEventFields(body.current_event),
        existing_tasks: existingTasks
            .filter((task) => task && typeof task === 'object')
            .slice(0, MAX_EXISTING_TASKS)
            .map((task) => ({
                title: normalizeText(task.title, 160),
                description: normalizeText(task.description, 300),
                due_date: validIsoDate(task.due_date),
                status: normalizeText(task.status, 40),
            })),
    };
}

function buildEventFormPrompt() {
    return `Bạn là AI chuyên sinh JSON cho form tạo sự kiện và công việc chuẩn bị của Gia Phả Việt.
Chỉ xử lý dữ liệu do input hiện tại cung cấp.
Không tự lấy, suy đoán hoặc nhắc tới dữ liệu ngoài input.
Không giải thích. Không markdown. Không dùng code fence.
Số công việc đúng bằng requested_task_count; mô tả mỗi công việc một câu, tối đa 25 từ.

Trả về JSON đúng schema:
{
  "status": "success",
  "mode": "event_create hoặc task_create",
  "event": {
    "title": "...",
    "event_date": "YYYY-MM-DD",
    "start_date": "YYYY-MM-DD",
    "end_date": "YYYY-MM-DD",
    "description": "..."
  },
  "manager_tasks": [
    {
      "title": "...",
      "description": "...",
      "due_date": "YYYY-MM-DD",
      "suggested_role": "manager",
      "status": "assigned"
    }
  ]
}`;
}

module.exports = { buildEventAiPayload, buildEventFormPrompt, normalizeEventFormResult };
