const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const controller = require('../src/modules/member/member.controller');

for (const [role, roleId] of [['admin', 1], ['manager', 2], ['member', 3]]) {
    test(role + ' nhận quyền trên từng bài và kỷ niệm', async () => {
        const req = { user: { id: 12, role_id: roleId }, query: {} };
        const mock = createMockDb(sql => {
            if (sql.includes('AS account_email')) return [[{ account_id: 12, clan_id: 3, role_id: roleId }]];
            if (sql.includes('FROM posts p')) {
                assert.match(sql, /SELECT p\.id, p\.author_id,/);
                return [[{ id: 4, author_id: 12 }, { id: 2, author_id: 13 }]];
            }
            if (sql.includes('FROM family_memories fm')) {
                return [[{ id: 4, clan_id: 3, author_account_id: 12 }, { id: 2, clan_id: 3, author_account_id: 13 }]];
            }
        });
        for (const [handler, field] of [['getGeneralPosts', 'posts'], ['getFamilyMemories', 'memories']]) {
            const res = mockRes();
            await controller[handler](req, res);
            assert.equal(res.statusCode, 200);
            assert.deepEqual(res.body[field].map(item => item.can_modify), [true, role !== 'member']);
            if (field === 'posts') assert.ok(res.body.posts.every(post => !Object.hasOwn(post, 'author_id')));
        }
        assert.equal(mock.find(/AS account_email/).length, 2);
    });
}

test('manager không sửa hoặc xóa bài của người khác ở dòng họ khác', async () => {
    createMockDb(sql => {
        if (sql.includes('FROM posts WHERE id')) return [[{ id: 4, clan_id: 7, author_id: 99 }]];
        if (sql.includes('AS account_email')) return [[{ clan_id: 3 }]];
        throw new Error('SQL ngoài dự kiến');
    });
    for (const handler of ['updatePost', 'deletePost']) {
        const res = mockRes();
        await controller[handler]({ params: { id: 4 }, user: { id: 12, role_id: 2 } }, res);
        assert.equal(res.statusCode, 403);
    }
});
