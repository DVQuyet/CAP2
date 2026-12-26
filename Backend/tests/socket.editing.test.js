// Handler "đang sửa người" của Socket.IO.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSocketServer, sign, until } = require('./helpers.socketServer');

const MANAGER = { id: 12, role_id: 2, status: 'active' }; // người được sửa cây không cần khóa

test('payload hỏng không làm ném lỗi ra ngoài handler (lỗi đó dừng cả máy chủ)', async (t) => {
    const { app, io, connect, close } = await startSocketServer({ account: MANAGER });
    t.after(close);
    const client = await connect(sign());
    const [socket] = io.of('/').sockets.values();
    const bad = [null, undefined, 'x', 5, true, [], {}, { person_id: null }, { person_id: [7] }, { person_id: { valueOf: 1, toString: 1 } }, { person_id: -1 }, { person_id: 1.5 }];
    for (const eventName of ['person_editing_start', 'person_editing_stop', 'register_user', 'family_tree_join']) {
        for (const listener of socket.listeners(eventName)) {
            for (const payload of bad) await listener(payload);
        }
    }
    assert.equal(app.locals.treeEditing.size, 0);

    client.emit('person_editing_start', { person_id: '7' });
    await until(() => app.locals.treeEditing.size === 1);
    client.emit('person_editing_stop', { personId: 7 });
    await until(() => app.locals.treeEditing.size === 0);
});

test('ngắt kết nối hoặc thôi sửa trong lúc máy chủ còn tra DB thì không treo trạng thái đang sửa', async (t) => {
    let release;
    let asked = 0;
    const waiting = () => new Promise((resolve) => { asked += 1; release = resolve; });
    const { app, io, connect, close } = await startSocketServer({ account: MANAGER, beforeFindPerson: waiting });
    t.after(close);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

    const leaving = await connect(sign());
    leaving.emit('person_editing_start', { person_id: 7 });
    await until(() => asked === 1);
    leaving.disconnect();
    await until(() => io.of('/').sockets.size === 0);
    release();
    await settle();
    assert.equal(app.locals.treeEditing.size, 0, 'đã ngắt kết nối');

    const stopping = await connect(sign());
    let presences = 0;
    stopping.on('family_tree_editing_users', () => { presences += 1; });
    stopping.emit('person_editing_start', { person_id: 7 });
    await until(() => asked === 2);
    await settle();
    presences = 0;
    stopping.emit('person_editing_stop', { person_id: 7 });
    await until(() => presences > 0);
    release();
    await settle();
    assert.equal(app.locals.treeEditing.size, 0, 'đã thôi sửa');
});
