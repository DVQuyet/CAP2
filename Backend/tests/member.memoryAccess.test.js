// Kỷ niệm: ai đọc được, đọc từ lúc nào. Chạy SQL thật trên SQLite trong bộ nhớ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const memories = require('../src/modules/member/memberMemory.controller');

const setup = (options) => seedTwoClans(createSqliteDb(options));
const visibleTo = async (state, accountId) => (await call(state, memories.getFamilyMemories, accountId)).body.memories.map((row) => row.title);

test('kỷ niệm từng chia sẻ cho người 13, đổi sang riêng tư thì người 13 không đọc được nữa', async () => {
    const state = setup();
    const created = await call(state, memories.createFamilyMemory, 20, {
        body: { title: 'Thư riêng', visibility: 'selected', readers: [{ account_id: 13, person_id: 113 }] },
    });
    assert.deepEqual(await visibleTo(state, 13), ['Thư riêng']);
    assert.deepEqual(await visibleTo(state, 12), []);

    const res = await call(state, memories.updateFamilyMemory, 20, { params: { id: created.body.memory_id }, body: { visibility: 'private' } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(await visibleTo(state, 13), []);
    assert.deepEqual(await visibleTo(state, 20), ['Thư riêng']);
    assert.deepEqual(state.all('SELECT * FROM family_memory_readers'), [], 'danh sách cũ phải được dọn');

    await call(state, memories.updateFamilyMemory, 20, { params: { id: created.body.memory_id }, body: { visibility: 'selected' } });
    assert.deepEqual(await visibleTo(state, 13), [], 'đổi lại "chọn người" không làm danh sách cũ sống lại');
});

test('danh sách người đọc còn sót từ trước ở kỷ niệm riêng tư không có tác dụng', async () => {
    const state = setup();
    state.insert('family_memories', { id: 1, clan_id: 3, author_account_id: 20, title: 'Cũ', visibility: 'private' });
    state.insert('family_memory_readers', { memory_id: 1, clan_id: 3, reader_account_id: 13, reader_person_id: 113 });
    assert.deepEqual(await visibleTo(state, 13), []);
});

test('đổi sang riêng tư: dọn danh sách lỗi thì phạm vi xem cũng không đổi; sửa tiêu đề không đụng danh sách', async (t) => {
    t.mock.method(console, 'error', () => {});
    const state = setup();
    state.insert('family_memories', { id: 1, clan_id: 3, author_account_id: 20, title: 'Cũ', visibility: 'selected' });
    state.insert('family_memory_readers', { memory_id: 1, clan_id: 3, reader_account_id: 13, reader_person_id: 113 });
    await call(state, memories.updateFamilyMemory, 20, { params: { id: 1 }, body: { title: 'Mới', visibility: 'selected' } });
    assert.deepEqual(await visibleTo(state, 13), ['Mới']);

    state.fail = /^DELETE FROM family_memory_readers/;
    const res = await call(state, memories.updateFamilyMemory, 20, { params: { id: 1 }, body: { visibility: 'private' } });
    assert.equal(res.statusCode, 500);
    assert.equal(state.all('SELECT visibility FROM family_memories')[0].visibility, 'selected');
});
