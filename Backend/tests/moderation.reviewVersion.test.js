// Người gửi sửa nội dung đúng lúc quản lý đang xem bản cũ: duyệt phải báo đã đổi, không duyệt nội dung chưa ai xem.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const moderation = require('../src/modules/manager/moderation.controller');

function setup() {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec("UPDATE people SET pending_bio = 'Tiểu sử đã xem', moderation_status = 'pending' WHERE id = 112");
    state.insert('posts', { id: 5, clan_id: 3, author_id: 12, description: 'Tiêu đề', content: 'Nội dung đã xem', status: 'pending' });
    state.insert('family_memories', { id: 6, clan_id: 3, author_account_id: 12, title: 'Kỷ niệm', content: 'Nội dung đã xem', status: 'pending' });
    return state;
}

const KINDS = [
    ['hồ sơ', 112, moderation.getPendingProfileUpdates, moderation.approveProfileUpdate, (body) => body[0],
        "UPDATE people SET pending_bio = 'Tiểu sử mới' WHERE id = 112", 'SELECT moderation_status AS status FROM people WHERE id = 112', 'none'],
    ['bài viết', 5, moderation.getPendingPosts, moderation.approvePost, (body) => body[0],
        "UPDATE posts SET content = 'Nội dung mới' WHERE id = 5", 'SELECT status FROM posts WHERE id = 5', 'approved'],
    ['kỷ niệm', 6, moderation.getPendingMemories, moderation.approveMemory, (body) => body.memories[0],
        "UPDATE family_memories SET content = 'Nội dung mới' WHERE id = 6", 'SELECT status FROM family_memories WHERE id = 6', 'approved'],
];

for (const [label, id, list, approve, pick, edit, read, done] of KINDS) {
    const approveWith = (state, body) => call(state, approve, 20, { params: { id: String(id) }, body });

    test(`${label}: nội dung đổi sau khi xem thì duyệt trả 409 và giữ trạng thái chờ`, async () => {
        const state = setup();
        const seen = pick((await call(state, list, 20)).body);
        assert.match(String(seen.review_version), /^[0-9a-f]{32}$/);
        state.sqlite.exec(edit);
        const res = await approveWith(state, { review_version: seen.review_version });
        assert.equal(res.statusCode, 409);
        assert.equal(res.body.code, 'CONTENT_CHANGED');
        assert.equal(state.all(read)[0].status, 'pending');
        assert.equal(state.all('SELECT id FROM notifications').length, 0);

        const fresh = pick((await call(state, list, 20)).body);
        assert.equal((await approveWith(state, { review_version: fresh.review_version })).statusCode, 200);
        assert.equal(state.all(read)[0].status, done);
        const again = await approveWith(state, { review_version: fresh.review_version });
        assert.equal(again.statusCode, 409);
        assert.match(again.body.message, /không còn chờ duyệt/);
    });

    test(`${label}: giao diện cũ không gửi review_version vẫn duyệt được`, async () => {
        const state = setup();
        assert.equal((await approveWith(state, {})).statusCode, 200);
        assert.equal(state.all(read)[0].status, done);
    });
}

test('kỷ niệm hẹn giờ: giờ hẹn trả kèm +07:00 như trang thành viên, và vẫn duyệt được đúng bản đã xem', async () => {
    const state = setup();
    state.sqlite.exec("UPDATE family_memories SET scheduled_publish_at = '2027-01-15 20:30:00' WHERE id = 6");
    const [seen] = (await call(state, moderation.getPendingMemories, 20)).body.memories;
    assert.equal(seen.scheduled_publish_at, '2027-01-15T20:30:00+07:00');
    assert.ok(!('scheduled_publish_vn' in seen));
    const res = await call(state, moderation.approveMemory, 20, { params: { id: '6' }, body: { review_version: seen.review_version } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
});
