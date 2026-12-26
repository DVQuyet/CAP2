// Thành viên sửa nội dung đã duyệt thì bài/kỷ niệm phải về hàng chờ và báo quản lý.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const controller = require('../src/modules/member/member.controller');

const KINDS = [
    { handler: 'updatePost', table: 'posts', row: { id: 4, author_id: 12, clan_id: 3, description: 'cũ', content: 'nội dung cũ' }, edit: { description: 'mới', content: 'nội dung cũ' } },
    { handler: 'updateFamilyMemory', table: 'family_memories', row: { id: 4, author_account_id: 12, clan_id: 3, title: 'cũ', content: 'nội dung cũ' }, edit: { title: 'cũ', content: 'mới' } },
];

async function edit(kind, { roleId = 3, status = 'approved', body = kind.edit } = {}) {
    const mock = createMockDb((sql) => {
        if (sql.startsWith('SHOW COLUMNS FROM notifications')) return [[{ Field: 'receiver_account_id' }]];
        if (sql.startsWith('SHOW COLUMNS')) return [[{ Field: 'visibility' }, { Field: 'scheduled_publish_at' }]];
        if (sql.includes(`FROM ${kind.table} WHERE id`)) return [[{ ...kind.row, status }]];
        if (sql.includes('AS account_email')) return [[{ account_id: 12, clan_id: 3, display_name: 'An' }]];
        if (sql.startsWith('SELECT DISTINCT a.id AS account_id')) return [[{ account_id: 77 }]];
        if (sql.startsWith('INSERT INTO notifications')) return [{ insertId: 1 }];
    });
    const res = mockRes();
    await controller[kind.handler]({ params: { id: 4 }, user: { id: 12, role_id: roleId }, body }, res);
    assert.equal(res.statusCode, 200);
    return {
        res,
        update: mock.find(new RegExp(`^UPDATE ${kind.table} SET`))[0],
        notices: mock.find(/^INSERT INTO notifications/),
    };
}

for (const kind of KINDS) {
    test(`${kind.handler}: thành viên sửa nội dung đã duyệt → pending và báo quản lý`, async () => {
        const { res, update, notices } = await edit(kind);
        assert.match(update.sql, /status = 'pending'/);
        assert.equal(update.params.at(-1), 4);
        assert.equal(res.body.status, 'pending');
        assert.equal(notices.length, 1);
        assert.equal(notices[0].params[0], 77);
        assert.equal(notices[0].params[1], 'pending_approval');
    });

    test(`${kind.handler}: bài bị từ chối sửa lại thì vào hàng chờ, bài đang chờ không báo lặp`, async () => {
        const rejected = await edit(kind, { status: 'rejected' });
        assert.match(rejected.update.sql, /status = 'pending', rejection_reason = NULL/);
        assert.equal(rejected.notices.length, 1);
        const pending = await edit(kind, { status: 'pending' });
        assert.match(pending.update.sql, /status = 'pending'/);
        assert.equal(pending.notices.length, 0);
    });

    test(`${kind.handler}: quản lý sửa, hoặc lưu mà không đổi nội dung, giữ trạng thái đã duyệt`, async () => {
        const unchanged = { [kind.table === 'posts' ? 'description' : 'title']: 'cũ', content: 'nội dung cũ' };
        for (const options of [{ roleId: 2 }, { roleId: 1 }, { body: unchanged }]) {
            const { res, update, notices } = await edit(kind, options);
            assert.doesNotMatch(update.sql, /status =/);
            assert.equal(res.body.status, 'approved');
            assert.equal(notices.length, 0);
        }
    });
}

test('kỷ niệm: chỉ đổi phạm vi xem thì không phải duyệt lại', async () => {
    const { update } = await edit(KINDS[1], { body: { visibility: 'private' } });
    assert.doesNotMatch(update.sql, /status =/);
});

// posts.content là NOT NULL: ghi null thì cả lần sửa lỗi 500.
test('updatePost: bài chỉ có ảnh lưu nội dung trống bằng chuỗi rỗng', async () => {
    const { update } = await edit(KINDS[0], { body: { description: 'chú thích ảnh', content: '' } });
    assert.match(update.sql, /description = \?, content = \?/);
    assert.deepEqual(update.params.slice(0, 2), ['chú thích ảnh', '']);
});
