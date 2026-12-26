// Admin duyệt hoặc từ chối bài viết: tác giả nhận thông báo như khi quản lý duyệt.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const { mockRes } = require('./helpers.mockDb');
const admin = require('../src/modules/admin/admin.controller');

function setup() {
    const state = seedTwoClans(createSqliteDb());
    state.insert('posts', { id: 5, clan_id: 3, author_id: 12, content: 'Nội dung', status: 'pending', rejection_reason: 'Lý do cũ' });
    return state;
}

async function setStatus(status, sent, postId = '5') {
    const res = mockRes();
    const locals = {
        emitToAccount: (id, name) => sent.push(`${name}@${id}`),
        emitToClan: (id, name) => sent.push(`${name}@họ ${id}`),
    };
    await admin.updatePostStatus({ user: { id: 1, role_id: 1 }, params: { postId }, body: { status }, app: { locals } }, res);
    return res;
}
const notices = (state) => state.all('SELECT receiver_account_id, type, title FROM notifications ORDER BY id');

test('duyệt: lưu một thông báo cho tác giả, bảng tin của đúng dòng họ tải lại', async () => {
    const state = setup();
    const sent = [];
    assert.equal((await setStatus('approved', sent)).statusCode, 200);
    assert.deepEqual(notices(state), [{ receiver_account_id: 12, type: 'approval_result', title: 'Bài viết đã được duyệt' }]);
    assert.deepEqual(sent, ['pending_approval_changed@họ 3', 'post_feed_updated@họ 3', 'new_notification@12']);
    assert.deepEqual(state.all('SELECT status, rejection_reason FROM posts'), [{ status: 'approved', rejection_reason: null }]);

    assert.equal((await setStatus('approved', sent)).statusCode, 200);
    assert.equal(notices(state).length, 1, 'bấm lại không báo thêm lần nữa');
});

test('từ chối có báo; đưa về chờ duyệt thì không báo; bài không có trả 404', async () => {
    const state = setup();
    await setStatus('rejected', []);
    assert.deepEqual(notices(state).map((row) => row.title), ['Bài viết bị từ chối']);
    const sent = [];
    await setStatus('pending', sent);
    assert.equal(notices(state).length, 1);
    assert.deepEqual(sent, ['pending_approval_changed@họ 3']);
    assert.equal((await setStatus('approved', [], '99')).statusCode, 404);
});
