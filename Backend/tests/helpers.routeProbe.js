// Q-6: gọi từng route bằng 4 loại người dùng nhưng KHÔNG chạy controller:
// giữ nguyên toàn bộ middleware đứng trước (verifyToken, checkRole, schema, giới hạn tốc độ) rồi dừng ở handler giả.
const express = require('express');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');

// Tài khoản trong DB giả. Dòng họ A: 2 (manager), 3 (member); dòng họ B: 4 (manager); 1 là admin.
const USERS = Object.freeze({
    anonymous: { id: null, label: 'chưa đăng nhập' },
    memberA: { id: 3, roleId: 3, label: 'member họ A' },
    managerA: { id: 2, roleId: 2, label: 'manager họ A' },
    managerB: { id: 4, roleId: 2, label: 'manager họ B' },
    admin: { id: 1, roleId: 1, label: 'admin' },
});

const roleOfAccount = (id) => Object.values(USERS).find((u) => u.id === Number(id))?.roleId;

function installMockDb() {
    createMockDb((sql, params) => {
        if (/FROM accounts WHERE id = \?/.test(sql)) {
            const roleId = roleOfAccount(params[0]);
            return [roleId ? [{ id: params[0], role_id: roleId, status: 'active' }] : []];
        }
        if (/^SHOW COLUMNS FROM/.test(sql)) return [[]];
        return [[]];
    });
    invalidateAccountCache();
}

const tokenOf = (user) => (user.id ? jwt.sign({ id: user.id }, process.env.JWT_SECRET) : null);

// Mỗi route một app riêng để handler/đường dẫn không chồng nhau.
async function startProbeServer(route) {
    const app = express();
    app.use(express.json());
    const gate = route.handlers.slice(0, -1);
    app[route.method.toLowerCase()](route.path, ...gate, (req, res) => res.status(204).end());
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    return { server, url: `http://127.0.0.1:${server.address().port}` };
}

// Trả về { anonymous: 401|..., memberA: ..., ... }: 204 nghĩa là qua hết cổng; 401/403 là bị chặn.
async function probeRoute(route) {
    const { server, url } = await startProbeServer(route);
    const concretePath = route.path.replace(/:[A-Za-z_]+\??/g, '1').replace(/\*[A-Za-z_]*/g, 'x');
    const out = {};
    try {
        for (const [name, user] of Object.entries(USERS)) {
            const token = tokenOf(user);
            const res = await fetch(url + concretePath, {
                method: route.method,
                headers: token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' },
                body: ['GET', 'HEAD', 'DELETE'].includes(route.method) ? undefined : '{}',
            });
            out[name] = res.status;
        }
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
    return out;
}

module.exports = { USERS, installMockDb, probeRoute };
