// Người đã chuyển dòng họ không còn quyền gì với dữ liệu của họ cũ. SQL thật trên SQLite trong bộ nhớ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const member = require('../src/modules/member/member.controller');
const { moveAccountClan } = require('../src/modules/genealogy/treePerson.repository');

// Tài khoản 70 viết bài và kỷ niệm ở họ 7 rồi chuyển sang họ 3.
function setup({ moved = true } = {}) {
    const state = seedTwoClans(createSqliteDb());
    state.insert('posts', { id: 1, clan_id: 7, author_id: 70, description: 'cũ', content: 'bài họ 7', status: 'approved' });
    state.insert('family_memories', { id: 1, clan_id: 7, author_account_id: 70, author_person_id: 170, title: 'cũ', content: 'kỷ niệm họ 7' });
    if (moved) {
        state.sqlite.exec('UPDATE people SET clan_id = 3 WHERE id = 170; UPDATE account_clans SET clan_id = 3 WHERE account_id = 70');
    }
    return state;
}

const ACTIONS = [
    ['deletePost', 'posts', {}], ['updatePost', 'posts', { description: 'mới' }],
    ['deleteFamilyMemory', 'family_memories', {}], ['updateFamilyMemory', 'family_memories', { title: 'mới' }],
];

for (const [handler, table, body] of ACTIONS) {
    test(`${handler}: tác giả đã chuyển họ nhận 403, dữ liệu họ cũ giữ nguyên; còn trong họ thì vẫn làm được`, async () => {
        const state = setup();
        const before = state.all(`SELECT * FROM ${table}`);
        const denied = await call(state, member[handler], 70, { params: { id: 1 }, body });
        assert.equal(denied.statusCode, 403, JSON.stringify(denied.body));
        assert.deepEqual(state.all(`SELECT * FROM ${table}`), before);

        const stay = setup({ moved: false });
        assert.equal((await call(stay, member[handler], 70, { params: { id: 1 }, body })).statusCode, 200);
        assert.equal((await call(setup(), member[handler], 77, { params: { id: 1 }, body })).statusCode, 200, 'quản lý họ 7 vẫn quản lý được');
    });
}

test('bình luận, thích bài của họ cũ trả 404', async () => {
    const state = setup();
    for (const handler of ['getPostComments', 'addPostComment', 'togglePostLike']) {
        const res = await call(state, member[handler], 70, { params: { id: 1 }, body: { content: 'chào' } });
        assert.equal(res.statusCode, 404, handler);
    }
});

test('sau khi chuyển họ: thông báo và bài đã gửi ở họ cũ không còn hiện, thông báo mới vẫn nhận', async () => {
    const state = setup({ moved: false });
    state.sqlite.exec("UPDATE account_clans SET created_at = '2026-01-01 00:00:00'");
    const notice = (title, created_at) => ({ receiver_account_id: 70, type: 'x', title, message: title, created_at });
    state.insert('notifications', notice('tin họ 7', '2026-02-01 00:00:00'));
    const seen = async () => {
        const list = (await call(state, member.getNotifications, 70)).body;
        const dashboard = (await call(state, member.getDashboard, 70)).body.notifications;
        const { posts } = (await call(state, member.getMySubmissions, 70)).body;
        assert.deepEqual(dashboard.map((row) => row.title), list.notifications.map((row) => row.title));
        return [list.notifications.map((row) => row.title), list.unread_count, posts.map((row) => row.description)];
    };
    assert.deepEqual(await seen(), [['tin họ 7'], 1, ['cũ']]);

    state.sqlite.exec('UPDATE people SET clan_id = 3 WHERE id = 170');
    await moveAccountClan(await require('../src/config/db').getConnection(), 170, 7, 3);
    state.insert('notifications', notice('tin họ 3', '2099-01-01 00:00:00'));
    state.insert('posts', { id: 2, clan_id: 3, author_id: 70, description: 'mới', content: 'bài họ 3', status: 'pending' });
    assert.deepEqual(await seen(), [['tin họ 3'], 1, ['mới']]);
});
