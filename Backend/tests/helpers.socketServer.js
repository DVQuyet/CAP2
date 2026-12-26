// Dựng Socket.IO thật (cổng ngẫu nhiên, DB giả) để thử bắt tay và handler như client thật.
process.env.JWT_SECRET ||= 'test-secret';
const http = require('node:http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { io: connectClient } = require('socket.io-client');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const { setupRealtime } = require('../src/socket/realtimeServer');

const sign = (extra = {}, options = {}) => jwt.sign({ id: 12, ...extra }, process.env.JWT_SECRET, options);

// state: dữ liệu DB giả, test đổi được giữa chừng. query(sql, params): trả lời trước câu mặc định. beforeFindPerson: chờ trước khi trả truy vấn người đang sửa.
async function startSocketServer(overrides = {}) {
    const state = { account: { id: 12, role_id: 3, status: 'active' }, context: { account_id: 12, person_id: 5, clan_id: 3 }, ...overrides };
    invalidateAccountCache();
    createMockDb(async (sql, params) => {
        const answer = state.query?.(sql, params);
        if (answer) return answer;
        if (/FROM accounts a LEFT JOIN account_clans/.test(sql)) return [[{ ...state.context }]];
        if (/FROM accounts WHERE id/.test(sql)) return [[{ ...state.account }]];
        if (/FROM people WHERE id/.test(sql)) { await state.beforeFindPerson?.(); return [[{ id: 7 }]]; }
        return [[]];
    });
    const app = { locals: { onlineUsers: {}, treeOnline: new Map(), treeEditing: new Map() } };
    const server = http.createServer();
    const io = new Server(server);
    setupRealtime(app, io);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const clients = [];

    // Trả client đã nối, hoặc { refused: <câu lỗi> } khi máy chủ từ chối.
    const connect = (token) => new Promise((resolve) => {
        const client = connectClient(`http://127.0.0.1:${server.address().port}`, { auth: { token }, reconnection: false, forceNew: true, transports: ['websocket'] });
        clients.push(client);
        client.on('connect', () => resolve(client));
        client.on('connect_error', (error) => resolve({ refused: error.message }));
    });
    const close = async () => {
        clients.forEach((client) => client.disconnect());
        await new Promise((resolve) => io.close(resolve));
    };
    return { app, io, state, connect, close };
}

// performance.now(): vẫn chạy khi test giữ Date bằng t.mock.timers. Chờ rộng tay vì máy chạy test có thể đang tải nặng.
const until = async (check, ms = 10000) => {
    const deadline = performance.now() + ms;
    while (!check()) {
        if (performance.now() > deadline) throw new Error('Quá thời gian chờ: ' + check);
        await new Promise((resolve) => setTimeout(resolve, 5));
    }
};

module.exports = { startSocketServer, sign, until };
