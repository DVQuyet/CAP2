// Người đã chuyển dòng họ không còn quyền gì với dữ liệu của họ cũ. SQL thật trên SQLite trong bộ nhớ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const member = require('../src/modules/member/member.controller');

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
