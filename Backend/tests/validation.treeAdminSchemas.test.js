// Schema của route ghi vị trí cây, xóa người và khu admin: body giao diện đang gửi phải qua nguyên vẹn, sai kiểu bị 400.
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const validation = require('../src/shared/validation/validate');

const schemaMiddleware = new Set();
const { validate } = validation;
validation.validate = (...args) => {
    const middleware = validate(...args);
    schemaMiddleware.add(middleware);
    return middleware;
};
const { listRoutes } = require('./helpers.routeTable');
const routes = listRoutes();

// Gọi thật qua HTTP nhưng chỉ chạy lớp schema (bỏ xác thực và controller).
async function runSchema(method, pattern, path, body) {
    const route = routes.find((r) => r.method === method && r.path === pattern);
    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app[method.toLowerCase()](pattern, ...route.handlers.filter((h) => schemaMiddleware.has(h)),
        (req, res) => res.json({ body: req.body ?? null }));
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    try {
        const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
            method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
        });
        return { status: res.status, ...(await res.json()) };
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
}

// Đúng dạng saveTreeLayoutAPI gửi: cả hồ sơ người, không chỉ tọa độ.
const treePerson = (id) => ({
    id, display_name: `Người ${id}`, gender: 1, generation: 3, birth_date: null, account_id: null, role_id: null,
    tree_x: id * 20, tree_y: -40, display_order: 0, avatar_url: '', bio: null,
});
const layout = (count) => {
    const people = Array.from({ length: count }, (_, index) => treePerson(index + 1));
    return {
        people, positions: people, clan_id: 3, client_layout_id: 'layout-1',
        line_routes: { 12: { trunkY: 90 } }, card_sizes: { 4: { width: 120, height: 60 } }, tree_style: { theme: 'red' },
    };
};
const clanForm = {
    clan_name: 'Họ Đinh', history: '', hall_address: '', manager_email: '', manager_password: '',
    manager_surname: '', manager_middle_name: '', manager_first_name: '',
};
const member = {
    display_name: 'Đinh An', first_name: 'An', middle_name: '', surname: 'Đinh', gender: 1,
    birth_date: '1950-02-03', hometown: null, clan_id: 3, generation: 4,
};
const event = { clan_id: 3, title: 'Giỗ tổ', event_date: '2027-01-02', description: '' };

const treeCases = ['/api', '/api/manager'].flatMap((base) => [
    ['PATCH', `${base}/people/layout`, `${base}/people/layout`,
        [layout(3), { ...layout(1), clan_id: null }, { people: [], line_routes: null }, {}],
        [{ positions: 'x' }, { positions: [5] }, { positions: [{ id: 'a', tree_x: 1, tree_y: 2 }] },
            { positions: [{ id: 1, tree_x: 'abc', tree_y: 2 }] }, { positions: [{ id: 1, tree_x: 1e300, tree_y: 2 }] },
            { line_routes: [1] }]],
    ['PATCH', `${base}/clans/:clanId/family-tree/layout`, `${base}/clans/3/family-tree/layout`,
        [layout(3)], [{ people: { a: 1 } }]],
    ['PATCH', `${base}/clans/:clanId/family-tree/layout`, `${base}/clans/abc/family-tree/layout`, [], [layout(1)]],
    ['PATCH', `${base}/people/:id/position`, `${base}/people/5/position`,
        [{ tree_x: 10, tree_y: -20 }, { tree_x: 10.5, tree_y: 0, display_order: 2 }],
        [{}, { tree_x: 10 }, { tree_x: null, tree_y: 1 }, { tree_x: 'x', tree_y: 1 }, { tree_x: 1, tree_y: 99999999999 }]],
    ['PATCH', `${base}/people/:id/position`, `${base}/people/abc/position`, [], [{ tree_x: 1, tree_y: 1 }]],
    ['DELETE', `${base}/people/:id`, `${base}/people/5`, [undefined], []],
    ['DELETE', `${base}/people/:id`, `${base}/people/abc`, [], [undefined]],
]);
const adminCases = [
    ['POST', '/api/admin/clans', '/api/admin/clans',
        [clanForm, { name: 'Họ Lê' }, { ...clanForm, manager_email: 'a@b.vn', manager_password: 'Mat-khau-123' }],
        [{ clan_name: { a: 1 } }, { clan_name: 'x'.repeat(201) }, { ...clanForm, history: ['x'] }]],
    ['PUT', '/api/admin/clans/:clanId', '/api/admin/clans/3', [clanForm], [{ clan_name: ['x'] }]],
    ['PUT', '/api/admin/clans/:clanId', '/api/admin/clans/abc', [], [clanForm]],
    ['DELETE', '/api/admin/clans/:clanId', '/api/admin/clans/3', [undefined], []],
    ['DELETE', '/api/admin/clans/:clanId', '/api/admin/clans/0', [], [undefined]],
    ['PUT', '/api/admin/members/:id', '/api/admin/members/5', [member, { ...member, birth_date: '', clan_id: null }],
        [{ ...member, display_name: 'x'.repeat(256) }, { ...member, birth_date: '2026-02-31' }, { ...member, clan_id: 'x' }]],
    ['DELETE', '/api/admin/members/:id', '/api/admin/members/x', [], [undefined]],
    ['POST', '/api/admin/events', '/api/admin/events', [event, { clan_id: 3, title: 'Họp họ' }],
        [{}, { title: 'Thiếu họ' }, { clan_id: 3 }, { ...event, title: '   ' }, { ...event, event_date: 'mai' }]],
    ['PUT', '/api/admin/events/:id', '/api/admin/events/4', [{ title: 'Giỗ tổ', event_date: '2027-01-02', description: null }, { event_date: '2027-01-02' }],
        [{ title: 'x'.repeat(256) }, { event_date: '02/01/2027' }]],
    ['DELETE', '/api/admin/events/:id', '/api/admin/events/x', [], [undefined]],
    ['DELETE', '/api/admin/gallery/:id', '/api/admin/gallery/x', [], [undefined]],
    ['DELETE', '/api/admin/gallery/:id', '/api/admin/gallery/8', [undefined], []],
    ['PATCH', '/api/admin/posts/:postId/status', '/api/admin/posts/8/status',
        [{ status: 'approved' }, { status: 'rejected' }], [{}, { status: 'xong' }]],
    ['DELETE', '/api/admin/posts/:postId', '/api/admin/posts/x', [], [undefined]],
];

for (const [method, pattern, path, valid, invalid] of [...treeCases, ...adminCases]) {
    test(`${method} ${path}: body thật đi qua, sai kiểu bị 400`, async () => {
        for (const body of valid) {
            const res = await runSchema(method, pattern, path, body);
            assert.equal(res.status, 200, JSON.stringify(res).slice(0, 300));
            if (body !== undefined) assert.deepEqual(res.body, JSON.parse(JSON.stringify(body)));
        }
        for (const body of invalid) {
            const res = await runSchema(method, pattern, path, body);
            assert.equal(res.status, 400, JSON.stringify(body)?.slice(0, 200));
            assert.equal(res.success, false);
        }
    });
}

test('lưu bố cục cây 6.000 người đi qua; quá 20.000 vị trí bị chặn', async () => {
    const pattern = '/api/people/layout';
    const positions = (count) => Array.from({ length: count }, (_, index) => ({ id: index + 1, tree_x: index, tree_y: 0 }));
    assert.equal((await runSchema('PATCH', pattern, pattern, { positions: positions(6000) })).status, 200);
    assert.equal((await runSchema('PATCH', pattern, pattern, { positions: positions(20001) })).status, 400);
});
