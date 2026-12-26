// Route ghi của khu quản lý, thành viên, thanh toán, gói cước, nhận lời mời phải có schema:
// body đang dùng thật (chép theo chỗ Frontend gọi) phải qua nguyên nghĩa, body sai kiểu bị 400 trước controller.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { listRoutes } = require('./helpers.routeTable');
const { installMockDb } = require('./helpers.routeProbe');

const MANAGER = 2;
const ADMIN = 1;
const M = '/api/manager';
const layout = { clan_id: 3, client_layout_id: 'tab-1', nodes: [{ person_id: 7, tree_x: -20, tree_y: 40.5 }], line_routes: { 5: { baseY: 12 } }, card_sizes: { 7: { w: 10 } } };
const editForm = {
    email: 'a@b.vn', status: 'active', role_id: '3', surname: 'Lê', middle_name: '', first_name: 'An', gender: '', birth_date: null,
    death_date: null, is_living: '1', generation: '2', branch: '', hometown: '', address: '', phone: '0901', people_email: '', avatar_url: '', bio: '', note: '',
};
const event = { title: 'Giỗ tổ', event_date: '2027-01-02', start_date: '2027-01-02', end_date: '2027-01-02', description: '', clan_id: 3 };
const campaign = {
    name: 'Quỹ 2027', description: '', target_goal: 0, year: 2027, amount_per_member: 200000, deadline: null,
    contribution_unit_definition: 'males_only', bank_name: '', bank_account: '', bank_owner: '', qr_code_media_id: null,
};
const plan = { code: 'PRO', name: 'Pro', description: '', price_vnd: 99000, billing_cycle: 'monthly', person_limit: 100, account_limit: 0, is_active: false };
const reason = [{}, { reason: 'Chưa phù hợp' }, { reason: '' }];

// [method, route, [body hợp lệ...], [body sai...], người gọi]
const BODY_CASES = [
    ['POST', `${M}/members`, [{ email: '', password: '', surname: 'Lê', gender: '1', birth_date: null, generation: '1', clan_id: '' }], [{ surname: { a: 1 } }, { first_name: 'x'.repeat(101) }]],
    ['PUT', `${M}/members/:id`, [editForm, { ...editForm, is_living: true, gender: 1, generation: 2 }, { status: 'rejected' }, { new_password: ' giữ khoảng trắng ' }], [{ bio: ['x'] }, { role_id: 'abc' }]],
    ['PUT', `${M}/members/:id/relations`, [
        { mode: 'bloodline', parent_father_id: '12', parent_mother_id: null },
        { mode: 'marriage', family_id: null, spouse_id: '9', children_ids: '1, 2' },
        { mode: 'marriage', children_ids: [1, 2], forceSaveHistoricalRelation: true, historicalOverrideReason: 'Theo gia phả giấy' },
    ], [{ mode: 'bloodline', parent_father_id: 'abc' }, { mode: {} }]],
    ['POST', `${M}/tree-edit-keys`, [{ member_account_id: 4, member_account_ids: [4] }, { member_account_ids: [4, 5] }], [{ member_account_ids: '4' }, { member_account_ids: ['x'] }]],
    ['POST', `${M}/events`, [event], [{ ...event, title: ['x'] }, { ...event, start_date: {} }]],
    ['PUT', `${M}/events/:id`, [event], [{ ...event, title: 'x'.repeat(256) }]],
    ['DELETE', `${M}/events/:id`, [undefined], []],
    ['POST', `${M}/tree/layout/batch`, [layout, {}], [{ ...layout, nodes: 'x' }, { ...layout, nodes: [{ person_id: 7, tree_x: 'trái' }] }, { ...layout, card_sizes: [] }]],
    ['POST', `${M}/tree/recompute-generations`, [{}, { clan_id: 3 }], [{ clan_id: 'x' }]],
    ['PUT', `${M}/tree/genealogy-policy`, [{ clan_id: 3, policy: { allow: true } }], [{ policy: 'x' }]],
    ['POST', `${M}/fund/campaigns`, [campaign], [{ ...campaign, amount_per_member: -1 }, { ...campaign, name: {} }, { ...campaign, year: 'nay' }]],
    ['PATCH', `${M}/fund/campaigns/:id`, [{ status: 'closed' }, { amount_per_member: 0 }], [{ status: 'xoa' }, { amount_per_member: 'nhiều' }]],
    ['POST', `${M}/fund/approve`, [{ transaction_id: 8, status: 'approved', manager_note: '' }, { transaction_id: 8, status: 'rejected' }], [{ status: 'approved' }, { transaction_id: { a: 1 }, status: 'approved' }]],
    ...['approve', 'approve-post', 'approve-profile', 'approve-memory'].map((p) => ['POST', `${M}/${p}/:id`, [undefined], []]),
    ['POST', `${M}/reject/:id`, [undefined, ...reason], [{ reason: { a: 1 } }]],
    ['POST', `${M}/reject-post/:id`, reason, [{ reason: 'x'.repeat(256) }]],
    ['POST', `${M}/reject-profile/:id`, reason, [{ reason: 'x'.repeat(256) }]],
    ['POST', `${M}/reject-memory/:id`, [...reason, { reason: 'x'.repeat(300) }], [{ reason: [] }]],
    ['DELETE', `${M}/members-archive/:id`, [undefined], []],
    ['DELETE', `${M}/tasks/:id`, [undefined, { clan_id: 3 }], []],
    ['POST', '/api/payments/sepay/create', [{ plan_code: 'PRO', period_quantity: 2 }, { clan_id: 3, plan_code: 'PRO', period_quantity: '2' }], [{ plan_code: {} }, { plan_code: 'PRO', period_quantity: 'hai' }]],
    ['PATCH', '/api/payments/:paymentId/cancel', [undefined], []],
    ['POST', '/api/billing/admin/plans', [plan], [{ ...plan, price_vnd: -1 }, { ...plan, name: [] }], ADMIN],
    ['PUT', '/api/billing/admin/plans/:planId', [plan, { is_active: true }], [{ person_limit: 1.5 }], ADMIN],
    ['PATCH', '/api/billing/admin/clans/:clanId/manual-upgrade', [{ plan_code: 'PRO', period_quantity: 1 }], [{ plan_code: ['PRO'] }], ADMIN],
    ['POST', '/api/invitations/accept', [{ token: 'abc', password: ' Mk#12345 ', confirm_password: ' Mk#12345 ' }], [{ token: { a: 1 } }, { token: 'abc', password: 'x'.repeat(129) }]],
    ['PUT', '/api/member/password', [{ current_password: ' cu ', new_password: 'Moi#12345' }], [{ current_password: {}, new_password: 'x' }]],
    ['POST', '/api/member/tree-edit-session', [{ key: 'ABC', activate: false }, {}], [{ key: ['ABC'] }]],
    ['POST', '/api/member/chat', [{ message: 'xin chào' }], [{ message: { a: 1 } }]],
    ['POST', '/api/member/reminders', [{ title: 'Họp họ', date: '2027-01-02', note: '' }], [{ title: 'Họp họ', date: ['2027-01-02'] }]],
    ['POST', '/api/member/content/profile', [{ bio: 'x', avatar_url: '', avatar_media_id: null }], [{ bio: {} }]],
    ...['notifications/:id/read', 'posts/:id/like', 'posts/:id', 'memories/:id'].map((p) => [
        p.endsWith('read') ? 'PATCH' : p.endsWith('like') ? 'POST' : 'DELETE', `/api/member/${p}`, [undefined], [],
    ]),
];

installMockDb();
const routes = listRoutes();

// Chạy đúng chuỗi middleware thật của route, thay controller bằng handler trả lại body đã qua schema.
async function withRoute(method, path, run) {
    const route = routes.find((r) => r.method === method && r.path === path);
    assert.ok(route, `không thấy ${method} ${path}`);
    const app = express();
    app.use(express.json());
    app[method.toLowerCase()](path, ...route.handlers.slice(0, -1), (req, res) => res.json({ body: req.body ?? null }));
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
        await run((body, { id = '5', user = MANAGER } = {}) => fetch(`http://127.0.0.1:${server.address().port}${path.replace(/:\w+/g, id)}`, {
            method,
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt.sign({ id: user }, process.env.JWT_SECRET)}` },
            body: body === undefined ? undefined : JSON.stringify(body),
        }));
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
}

for (const [method, path, valid, invalid, user] of BODY_CASES) {
    test(`${method} ${path}: body thật qua, body sai kiểu bị 400`, async () => {
        await withRoute(method, path, async (call) => {
            for (const body of valid) {
                const res = await call(body, { user });
                const data = await res.json();
                assert.equal(res.status, 200, `${JSON.stringify(body)} → ${JSON.stringify(data)}`);
                for (const [key, value] of Object.entries(body || {})) {
                    if (value === null || typeof value === 'object') assert.deepEqual(data.body[key], value, key);
                    else assert.equal(String(data.body[key]), String(value), key); // mật khẩu không được bị trim
                }
            }
            for (const body of invalid) {
                const res = await call(body, { user });
                assert.equal(res.status, 400, JSON.stringify(body));
                assert.equal((await res.json()).success, false);
            }
            if (path.includes(':')) assert.equal((await call(undefined, { id: 'abc', user })).status, 400, 'id sai');
        });
    });
}

test('nhập Excel quỹ: file quá 5 MB và sai trường bị 400 kèm thông báo, file nhỏ đi tiếp', async () => {
    const route = routes.find((r) => r.path === `${M}/fund/import`);
    const app = express();
    app.post(route.path, ...route.handlers.slice(0, -1), (req, res) => res.json({ size: req.file.size }));
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const send = (field, bytes) => {
        const form = new FormData();
        form.append(field, new Blob([bytes]), 'quy.xlsx');
        return fetch(`http://127.0.0.1:${server.address().port}${route.path}`, {
            method: 'POST', body: form, headers: { Authorization: `Bearer ${jwt.sign({ id: MANAGER }, process.env.JWT_SECRET)}` },
        });
    };
    try {
        const workbook = await require('../src/shared/utils/workbook').rowsToWorkbookBuffer([{ name: 'Quỹ', rows: [{ Thu: 100 }] }]);
        assert.deepEqual(await (await send('file', workbook)).json(), { size: workbook.length });
        const big = await send('file', new Uint8Array(5 * 1024 * 1024 + 1));
        assert.equal(big.status, 400);
        assert.match((await big.json()).message, /vượt quá 5 MB/);
        const wrong = await send('image', workbook);
        assert.equal(wrong.status, 400);
        assert.match((await wrong.json()).message, /file Excel/);
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});
