const test = require('node:test');
const assert = require('node:assert/strict');
const { startSocketServer, sign } = require('./helpers.socketServer');
const { signMediaToken } = require('../src/config/jwt');

test('token đăng nhập vào được phòng tài khoản và phòng dòng họ', async (t) => {
    const { io, connect, close } = await startSocketServer();
    t.after(close);
    const client = await connect(sign());
    assert.equal(client.connected, true);
    assert.deepEqual([...io.of('/').adapter.rooms.keys()].filter((room) => /^(account|clan)_/.test(room)).sort(), ['account_12', 'clan_3']);
});

test('token chỉ để xem ảnh, token không gắn tài khoản, token hết hạn hoặc thiếu token đều bị từ chối', async (t) => {
    const { io, connect, close } = await startSocketServer();
    t.after(close);
    for (const token of [signMediaToken(12), sign({ id: undefined, email: 'a@b.c' }), sign({}, { expiresIn: -5 }), 'rác', { a: 1 }, undefined]) {
        assert.match((await connect(token)).refused || 'được nối', /^Socket /);
    }
    assert.equal(io.of('/').sockets.size, 0);
});

test('tài khoản chờ duyệt, bị từ chối hoặc token cấp trước lần đổi mật khẩu bị từ chối như ở API', async (t) => {
    const cases = [
        [{ status: 'pending' }, 'ACCOUNT_PENDING'],
        [{ status: 'rejected' }, 'ACCOUNT_DISABLED'],
        [{ status: 'active', password_changed_ts: Math.floor(Date.now() / 1000) + 60 }, 'TOKEN_INVALID'],
    ];
    for (const [account, code] of cases) {
        const { connect, close } = await startSocketServer({ account: { id: 12, role_id: 3, ...account } });
        t.after(close);
        assert.equal((await connect(sign())).refused, `Socket JWT rejected: ${code}`);
    }
});
