// Kết nối đang mở phải bị ngắt khi token hết hạn, tài khoản bị khóa hoặc tài khoản chuyển dòng họ.
process.env.SOCKET_RECHECK_MS = '40';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSocketServer, sign, until } = require('./helpers.socketServer');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('tới hạn token thì máy chủ ngắt kết nối và không gửi sự kiện của dòng họ nữa', async (t) => {
    const { app, io, connect, close } = await startSocketServer();
    t.after(close);
    const client = await connect(sign({}, { expiresIn: '1h' }));
    const received = [];
    client.on('tree_updated', (data) => received.push(data));
    await pause(100);
    assert.equal(client.connected, true, 'chưa tới hạn thì còn kết nối');
    // Vặn đồng hồ qua hạn sau khi đã kết nối: không phụ thuộc máy bắt tay nhanh hay chậm.
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 3601 * 1000 });
    await until(() => !client.connected);
    io.to('clan_3').emit('tree_updated', { clan_id: 3 });
    await pause(50);
    assert.deepEqual(received, []);
    assert.equal(app.locals.treeOnline.size, 0);
});

test('phiên còn hợp lệ thì các lần kiểm lại không ngắt kết nối; DB lỗi tạm thời cũng không', async (t) => {
    const { state, connect, close } = await startSocketServer();
    t.after(close);
    const client = await connect(sign({}, { expiresIn: '1h' }));
    await pause(150);
    assert.equal(client.connected, true);
    Object.defineProperty(state, 'account', { get() { throw new Error('mất kết nối DB'); } });
    invalidateAccountCache();
    await pause(150);
    assert.equal(client.connected, true);
});

test('tài khoản bị khóa, chuyển dòng họ hoặc đổi vai trò sau khi kết nối thì bị ngắt ở lần kiểm lại', async (t) => {
    const changes = [(state) => { state.account.status = 'rejected'; invalidateAccountCache(); }, (state) => { state.context.clan_id = 7; },
        (state) => { state.account.role_id = 2; invalidateAccountCache(); }];
    for (const change of changes) {
        const { io, state, connect, close } = await startSocketServer();
        t.after(close);
        const client = await connect(sign());
        change(state);
        await until(() => !client.connected);
        assert.equal(io.of('/').adapter.rooms.has('clan_3'), false);
    }
});
