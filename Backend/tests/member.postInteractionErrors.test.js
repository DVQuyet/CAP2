// Lỗi DB khi bình luận, thích bài: client chỉ nhận câu chung, không nhận mã lỗi của DB.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { addPostComment, togglePostLike } = require('../src/modules/member/memberPostInteraction.controller');
const { postInteractionErrorResponse } = require('../src/modules/member/memberPosts.helpers');
const { mockRes } = require('./helpers.mockDb');

test('bình luận gặp lỗi DB: trả 500 kèm câu chung, không kèm mã lỗi', async (t) => {
    t.mock.method(console, 'error', () => {});
    const state = seedTwoClans(createSqliteDb());
    state.before = () => { throw Object.assign(new Error("Unknown column 'x'"), { code: 'ER_BAD_FIELD_ERROR' }); };
    for (const handler of [addPostComment, togglePostLike]) {
        const res = await call(state, handler, 12, { params: { id: '5' }, body: { content: 'Chào' } });
        assert.equal(res.statusCode, 500);
        assert.doesNotMatch(JSON.stringify(res.body), /ER_|column/);
    }
});

test('hồ sơ hoặc bài viết không còn: giữ mã PROFILE_OR_POST_MISSING để giao diện nêu rõ', () => {
    const res = mockRes();
    postInteractionErrorResponse(res, { code: 'ER_NO_REFERENCED_ROW_2' }, 'x');
    assert.deepEqual([res.statusCode, res.body.code], [409, 'PROFILE_OR_POST_MISSING']);
});
