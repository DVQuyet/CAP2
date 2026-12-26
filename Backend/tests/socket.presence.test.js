// Danh sách "đang xem / đang sửa cây": không lộ người bị ẩn và id tài khoản cho thành viên thường; chỉ người sửa được mới báo "đang sửa".
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSocketServer, sign, until } = require('./helpers.socketServer');

// Tài khoản 12 là quản lý (hồ sơ 5); 13, 14 là thành viên (hồ sơ 6 và 9). Hồ sơ 9 chỉ có mặt qua gia đình ẩn với người 7.
const PERSON_OF = { 12: 5, 13: 6, 14: 9 };
const HIDDEN = 9;
const HALF_HOUR = 30 * 60 * 1000;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function start(t, { grantOf = null, familiesFail = false } = {}) {
    const server = await startSocketServer({
        query(sql, params) {
            const id = Number([params[0]].flat()[0]);
            if (/FROM accounts a\b/.test(sql)) return [[{ account_id: id, person_id: PERSON_OF[id], clan_id: 3 }]];
            if (/FROM accounts WHERE id/.test(sql)) return [[{ id, role_id: id === 12 ? 2 : 3, status: 'active' }]];
            if (/FROM member_tree_edit_keys/.test(sql)) {
                return [grantOf === id ? [{ id: 1, member_account_id: id, member_person_id: PERSON_OF[id], clan_id: 3, created_at: new Date(),
                    expires_at: new Date(Date.now() + HALF_HOUR), expires_remaining_ms: HALF_HOUR, created_remaining_ms: HALF_HOUR }] : []];
            }
            if (/generation IN/.test(sql)) return [[{ id: 6 }, { id: 7 }, { id: HIDDEN }]];
            if (/SELECT id, generation FROM people/.test(sql)) return [[{ id, generation: 2 }]];
            if (/FROM people WHERE id/.test(sql)) return [[{ id }]];
            if (/JOIN children/.test(sql)) return [[]];
            if (/FROM families/.test(sql)) {
                if (familiesFail) throw new Error('mất kết nối DB');
                return [[{ id: 1, father_id: 7, mother_id: 8, visibility: 'public' }, { id: 2, father_id: 7, mother_id: HIDDEN, visibility: 'managers' }]];
            }
            return null;
        },
    });
    t.after(server.close);
    const join = async (id) => {
        const client = await server.connect(sign({ id }));
        client.last = {};
        for (const name of ['family_tree_online_users', 'family_tree_editing_users']) client.on(name, (data) => { client.last[name] = data.users; });
        client.emit('family_tree_join');
        await until(() => client.last.family_tree_editing_users);
        return client;
    };
    return { ...server, join };
}
const editing = (client) => (client.last.family_tree_editing_users || []).map((item) => item.person_id);
const online = (client) => (client.last.family_tree_online_users || []).map((item) => item.person_id).sort();

test('quản lý sửa người bị ẩn: quản lý khác thấy, thành viên thường không nhận id người đó', async (t) => {
    const { join } = await start(t);
    const [manager, member] = [await join(12), await join(13)];
    manager.emit('person_editing_start', { person_id: HIDDEN });
    manager.emit('person_editing_start', { person_id: 7 });
    await until(() => editing(manager).length === 2 && editing(member).length === 1);
    await pause(50);
    assert.deepEqual(editing(manager).sort(), [7, HIDDEN]);
    assert.deepEqual(member.last.family_tree_editing_users, [{ clan_id: 3, person_id: 7 }], 'không kèm id tài khoản người sửa');
    assert.ok(manager.last.family_tree_editing_users.every((item) => item.account_id === 12));
});

test('người bị ẩn đang trực tuyến: thành viên khác không thấy, chính họ và quản lý thấy', async (t) => {
    const { join } = await start(t);
    const [manager, member, self] = [await join(12), await join(13), await join(14)];
    await until(() => online(manager).length === 3 && online(self).length === 3 && online(member).length === 2);
    assert.deepEqual(online(member), [5, 6]);
    assert.deepEqual(member.last.family_tree_online_users.filter((item) => item.account_id), [{ clan_id: 3, person_id: 6, account_id: 13 }]);
    assert.deepEqual(online(self), [5, 6, HIDDEN]);
});

test('thành viên không có khóa sửa không báo được "đang sửa"', async (t) => {
    const { app, join } = await start(t);
    const member = await join(13);
    member.emit('person_editing_start', { person_id: 7 });
    await pause(150);
    assert.equal(app.locals.treeEditing.size, 0);
});

test('thành viên có khóa còn hạn: báo được người trong phạm vi, không báo được người bị ẩn; vẫn nhận ra dòng của mình', async (t) => {
    const { app, join } = await start(t, { grantOf: 13 });
    const member = await join(13);
    member.emit('person_editing_start', { person_id: HIDDEN });
    member.emit('person_editing_start', { person_id: 7 });
    await until(() => editing(member).length === 1);
    await pause(100);
    assert.equal(app.locals.treeEditing.size, 1);
    assert.deepEqual(member.last.family_tree_editing_users, [{ clan_id: 3, person_id: 7, account_id: 13 }]);
});

test('không đọc được danh sách quan hệ ẩn: thành viên chỉ thấy chính mình, quản lý vẫn thấy đủ', async (t) => {
    const { join } = await start(t, { familiesFail: true });
    const logError = console.error;
    console.error = () => {};
    t.after(() => { console.error = logError; });
    const [manager, member] = [await join(12), await join(13)];
    await until(() => online(manager).length === 2);
    assert.deepEqual(online(member), [6]);
});
