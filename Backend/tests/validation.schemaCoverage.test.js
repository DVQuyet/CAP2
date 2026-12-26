// Mọi route ghi phải có schema (shared/validation); ngoại lệ nằm trong danh sách dưới đây kèm lý do.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const validation = require('../src/shared/validation/validate');

// Đánh dấu middleware do validate() tạo ra; phải bọc trước khi nạp các file schema.
const schemaMiddleware = new Set();
const { validate } = validation;
validation.validate = (...args) => {
    const middleware = validate(...args);
    schemaMiddleware.add(middleware);
    return middleware;
};
const { listRoutes } = require('./helpers.routeTable');
const routes = listRoutes();

const EXEMPT = [
    // Không đọc body, query hay params.
    'POST /api/calendar/reminders/run', 'POST /api/auth/register-clan',
    'DELETE /api/manager/members-archive', 'PATCH /api/member/notifications/read-all',
    'POST /api/manager/fund/import', // chỉ nhận file, không đọc trường chữ nào
    // Chưa có schema: cây gia phả.
    'PATCH /api/clans/:clanId/family-tree/layout', 'PATCH /api/people/layout', 'PATCH /api/people/:id/position', 'DELETE /api/people/:id',
    'PATCH /api/manager/clans/:clanId/family-tree/layout', 'PATCH /api/manager/people/layout',
    'PATCH /api/manager/people/:id/position', 'DELETE /api/manager/people/:id',
];
// Chưa có schema: khu admin (trừ nội dung trang chủ), trợ lý AI, ghi âm.
const EXEMPT_PREFIX = /^\w+ \/api\/(admin\/(?!landing)|chatbot\/|voice\/)/;

test('route ghi mới không có schema thì test này đỏ', () => {
    const missing = routes
        .filter((r) => r.method !== 'GET' && !r.handlers.some((h) => schemaMiddleware.has(h)))
        .map((r) => `${r.method} ${r.path}`)
        .filter((name) => !EXEMPT_PREFIX.test(name) && !EXEMPT.includes(name));
    assert.deepEqual(missing, []);
});

// Chạy riêng lớp schema của route (bỏ xác thực và controller).
async function runSchema(path, body) {
    const route = routes.find((r) => r.method === 'POST' && r.path === path);
    const app = express();
    app.use(express.json());
    app.post(path, ...route.handlers.filter((h) => schemaMiddleware.has(h)), (req, res) => res.json(req.body));
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
        const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        return { status: res.status, body: await res.json() };
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
}

const eventForm = {
    mode: 'task_create', prompt: 'x'.repeat(3000), requested_task_count: 5, today: '2026-12-26', clan_id: 3,
    current_event: { id: 9, title: 'Giỗ tổ', start_date: '2027-01-02', end_date: '', description: '', clan_id: 3 },
    existing_tasks: [
        { id: 4, event_id: 9, title: 'Mua hoa', description: null, due_date: '', status: 'assigned', source: 'assigned' },
        { id: 'ai-1-0-ab', event_id: 9, title: 'Nấu cỗ', description: '', due_date: '2027-01-01', status: 'assigned', source: 'ai' },
    ],
};
const sepay = {
    id: 92704, gateway: 'Vietcombank', transactionDate: '2026-12-26 14:02:37', accountNumber: '0123499999', code: null,
    content: 'GPV ABC123', transferType: 'in', transferAmount: 99000, accumulated: 19077000, subAccount: null,
    referenceCode: 'MBVCB.3278907687', description: '',
};

for (const [path, valid, invalid] of [
    ['/api/ai/event-form/generate', [eventForm, { ...eventForm, current_event: null, existing_tasks: [], clan_id: undefined }, {}],
        [{ prompt: { a: 1 } }, { ...eventForm, existing_tasks: 'x' }, { ...eventForm, current_event: 'x' }]],
    ['/api/ai/genealogy/extract', [{ input_source: 'text', prompt: 'x'.repeat(9000), clan_id: null, context: { screen: 'family_tree_editor' } }, { prompt: '' }],
        [{ prompt: ['x'] }, { prompt: 'x'.repeat(100001) }]],
    ['/api/payments/sepay/webhook', [sepay, { content: 'GPV ABC123', amount: '99000' }], [{ ...sepay, content: { a: 1 } }, { ...sepay, description: ['x'] }]],
    ['/api/manager/tree/import.gedcom/preview', [{ clan_id: '3' }, {}], [{ clan_id: ['3', '4'] }]],
]) {
    test(`POST ${path}: body thật đi qua nguyên vẹn, sai kiểu bị 400`, async () => {
        for (const body of valid) {
            const res = await runSchema(path, body);
            assert.equal(res.status, 200, JSON.stringify(res.body));
            assert.deepEqual(res.body, JSON.parse(JSON.stringify(body)));
        }
        for (const body of invalid) {
            const res = await runSchema(path, body);
            assert.equal(res.status, 400, JSON.stringify(body).slice(0, 200));
            assert.equal(res.body.success, false);
        }
    });
}
