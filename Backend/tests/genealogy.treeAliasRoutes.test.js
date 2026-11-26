// Route bí danh /api/people, /api/families... phải kiểm đầu vào y như bản /api/manager/... (Q-3).
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const treeAliasRoutes = require('../src/modules/genealogy/tree.routes');
const managerRoutes = require('../src/modules/manager/manager.routes');

const MEMBER_ID = 7301;
let server;
let baseUrl;
let mock;

test.before(async () => {
    mock = createMockDb((sql) => {
        if (/FROM accounts WHERE id = \?/.test(sql)) return [[{ id: MEMBER_ID, role_id: 3, status: 'active' }]];
        if (/FROM archived_members/.test(sql)) return [[]];
        throw new Error(`Không mong đợi truy vấn: ${sql}`);
    });
    invalidateAccountCache();
    const app = express();
    app.use(express.json());
    app.use('/api', treeAliasRoutes);
    app.use('/api/manager', managerRoutes);
    server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

const token = () => jwt.sign({ id: MEMBER_ID }, process.env.JWT_SECRET, { expiresIn: '1h' });
const call = (method, path, body, auth = true) => fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${token()}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
});

// [method, đường dẫn sau /api hoặc /api/manager, body sai]
const BAD_INPUTS = [
    ['POST', '/people', { display_name: 'x'.repeat(200) }],
    ['POST', '/people', { parent_father_id: 'abc' }],
    ['PATCH', '/people/link', { person_id: 'abc' }],
    ['PATCH', '/people/link', { person_id: 5, parent_mother_id: -3 }],
    ['PATCH', '/people/abc', { display_name: 'Tên' }],
    ['PATCH', '/people/5', { email: 'y'.repeat(300) }],
    ['POST', '/families', { father_id: 'cha' }],
    ['POST', '/families/abc/children', { person_id: 5 }],
    ['POST', '/families/3/children', { child_id: 'con' }],
];

for (const [method, path, body] of BAD_INPUTS) {
    test(`dữ liệu sai qua bí danh ${method} /api${path} nhận 400 như /api/manager${path}`, async () => {
        const viaManager = await call(method, `/api/manager${path}`, body);
        const viaAlias = await call(method, `/api${path}`, body);
        assert.strictEqual(viaManager.status, 400);
        assert.strictEqual(viaAlias.status, 400);
        assert.deepStrictEqual(await viaAlias.json(), await viaManager.json());
    });
}

test('bí danh không có token bị 401', async () => {
    const response = await call('POST', '/api/people', { display_name: 'A' }, false);
    assert.strictEqual(response.status, 401);
});

test('dữ liệu sai bị chặn trước controller: không có truy vấn nào ngoài tra tài khoản', () => {
    const others = mock.calls.filter((c) => !/FROM (accounts|archived_members)/.test(c.sql));
    assert.deepStrictEqual(others, []);
});

const routeHandles = (router) => {
    const map = new Map();
    for (const layer of router.stack) {
        if (!layer.route) continue;
        for (const method of Object.keys(layer.route.methods)) {
            const key = `${method.toUpperCase()} ${layer.route.path}`;
            if (!map.has(key)) map.set(key, layer.route.stack.map((l) => l.handle));
        }
    }
    return map;
};

test('mỗi route bí danh dùng đúng mảng middleware của bản /api/manager', () => {
    const alias = routeHandles(treeAliasRoutes);
    const manager = routeHandles(managerRoutes);
    assert.ok(alias.size >= 10);
    for (const [key, handles] of alias) {
        assert.ok(manager.has(key), `thiếu bản /api/manager cho ${key}`);
        assert.strictEqual(handles.length, manager.get(key).length, key);
        handles.forEach((handle, i) => assert.strictEqual(handle, manager.get(key)[i], `${key} lớp ${i}`));
    }
});
