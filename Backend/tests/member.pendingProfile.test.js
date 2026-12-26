// Hồ sơ chờ duyệt của thành viên. SQL thật trên SQLite trong bộ nhớ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const member = require('../src/modules/member/member.controller');

const pendingOf = (state, id) => ({ ...state.all(
    `SELECT pending_bio, pending_avatar_url, pending_avatar_media_id, moderation_status FROM people WHERE id = ${id}`
)[0] });

async function propose(state, body) {
    const res = await call(state, member.proposeProfileUpdate, 12, { body });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
}

test('gửi riêng ảnh rồi riêng tiểu sử: phần đang chờ duyệt trước đó không mất', async () => {
    const state = seedTwoClans(createSqliteDb());
    await propose(state, { bio: 'Tiểu sử mới' });
    await propose(state, { avatar_url: '/api/media/9', avatar_media_id: 9 });
    const both = {
        pending_bio: 'Tiểu sử mới', pending_avatar_url: '/api/media/9', pending_avatar_media_id: 9, moderation_status: 'pending',
    };
    assert.deepEqual(pendingOf(state, 112), both);
    await propose(state, { bio: 'Tiểu sử sửa lại' });
    assert.deepEqual(pendingOf(state, 112), { ...both, pending_bio: 'Tiểu sử sửa lại' });
    // Đổi sang ảnh ngoài thì id tệp của ảnh cũ không được giữ lại.
    await propose(state, { avatar_url: 'https://example.com/a.png', avatar_media_id: null });
    assert.equal(pendingOf(state, 112).pending_avatar_media_id, null);
});

test('nội dung đã bị từ chối không quay lại hàng chờ khi gửi phần khác', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec("UPDATE people SET pending_bio = 'bị từ chối', moderation_status = 'rejected' WHERE id = 112");
    await propose(state, { avatar_url: '/api/media/9', avatar_media_id: 9 });
    assert.equal(pendingOf(state, 112).pending_bio, null);
    assert.equal(pendingOf(state, 112).moderation_status, 'pending');
});
