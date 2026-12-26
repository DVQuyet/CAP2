// Thông báo "chờ duyệt" chỉ tới quản lý đang quản lý đúng dòng họ đó.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { getClanManagerAccounts } = require('../src/modules/manager/managerClan.service');
const { submitMaterial } = require('../src/modules/member/memberPost.controller');

// Quản lý 30 chưa có accounts.person_id: đang hoạt động ở họ 3, còn liên kết chờ duyệt (hoặc liên kết phụ) ở họ 7.
function setup(otherStatus) {
    const state = seedTwoClans(createSqliteDb());
    state.insert('people', { id: 130, clan_id: 3, display_name: 'Ba' }, { id: 131, clan_id: 7, display_name: 'Bảy' });
    state.insert('accounts', { id: 30, email: 'tk30@example.test', role_id: 2 });
    state.insert('account_clans', { account_id: 30, clan_id: 3, person_id: 130, status: 'active' },
        { account_id: 30, clan_id: 7, person_id: 131, status: otherStatus });
    return state;
}

for (const status of ['pending', 'rejected', 'active']) {
    test(`quản lý của họ 3 có liên kết ${status} ở họ 7 không nhận tin của họ 7`, async () => {
        setup(status);
        assert.deepEqual((await getClanManagerAccounts(3)).sort(), [20, 30]);
        assert.deepEqual(await getClanManagerAccounts(7), [77]);
    });
}

test('gửi bài ở họ 7: chỉ quản lý họ 7 có thông báo', async () => {
    const state = setup('pending');
    const res = await call(state, submitMaterial, 70, { body: { content: 'bài mới' } });
    assert.equal(res.body.status, 'pending');
    assert.deepEqual(state.all('SELECT receiver_account_id AS id FROM notifications'), [{ id: 77 }]);
});

test('quản lý đã chuyển hồ sơ sang họ 7 không còn nhận tin của họ 3', async () => {
    const state = setup('pending');
    state.sqlite.exec('UPDATE people SET clan_id = 7 WHERE id = 120');
    assert.deepEqual(await getClanManagerAccounts(3), [30]);
});

test('nội dung chờ duyệt: mỗi quản lý nhận đúng một tin realtime, cả dòng họ không nhận', async () => {
    const state = setup('pending');
    const events = [];
    await call(state, submitMaterial, 12, { body: { content: 'bài mới' }, events });
    const rooms = events.filter(({ event }) => event === 'pending_approval_changed').map(({ room }) => room);
    assert.deepEqual(rooms.sort(), ['account_20', 'account_30']);
    assert.ok(!events.some(({ room }) => room.startsWith('clan_')));
});
