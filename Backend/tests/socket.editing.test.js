// Handler "đang sửa người" của Socket.IO.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSocketServer, sign, until } = require('./helpers.socketServer');

test('payload hỏng không làm ném lỗi ra ngoài handler (lỗi đó dừng cả máy chủ)', async (t) => {
    const { app, io, connect, close } = await startSocketServer();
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
