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

// Giờ hẹn là giờ Việt Nam. 17:00 ngày 26/12 giờ Việt Nam = 10:00 UTC. NOW() của DB chạy UTC (TiDB) hay +7 đều phải ra cùng kết quả.
for (const [name, sent] of [['ô chọn giờ của giao diện', '2026-12-26T17:00'], ['ISO có múi giờ UTC', '2026-12-26T10:00:00.000Z'], ['ISO +07:00', '2026-12-26T17:00:00+07:00']]) {
    for (const dbOffsetHours of [0, 7]) {
        test(`hẹn giờ (${name}, DB lệch UTC ${dbOffsetHours} giờ): trước giờ hẹn không ai khác thấy, đúng giờ thì mở`, async (t) => {
            t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-26T09:59:00Z') });
            const state = setup({ dbOffsetHours });
            const created = await call(state, memories.createFamilyMemory, 20, { body: { title: 'Hẹn', scheduled_publish_at: sent } });
            assert.equal(created.statusCode, 200, JSON.stringify(created.body));
            assert.equal(state.all('SELECT scheduled_publish_at AS at FROM family_memories')[0].at, '2026-12-26 17:00:00');
            assert.deepEqual(await visibleTo(state, 13), []);

            const own = await call(state, memories.getFamilyMemories, 20);
            assert.equal(own.body.memories[0].scheduled_publish_at, '2026-12-26T17:00:00+07:00', 'client nhận giờ kèm múi giờ');

            t.mock.timers.setTime(Date.parse('2026-12-26T10:00:00Z'));
            assert.deepEqual(await visibleTo(state, 13), ['Hẹn']);
        });
    }
}

test('giờ hẹn sai định dạng hoặc ngày không có thật trả 400, không lặng lẽ đăng ngay', async () => {
    const state = setup();
    for (const scheduled_publish_at of ['26/12/2026 17:00', '2026-02-31T08:00', '2026-12-26', '2026-12-26T25:00']) {
        const res = await call(state, memories.createFamilyMemory, 20, { body: { title: 'Hẹn', scheduled_publish_at } });
        assert.equal(res.statusCode, 400, scheduled_publish_at);
        assert.match(res.body.message, /Thời điểm công khai/);
    }
    assert.deepEqual(state.all('SELECT id FROM family_memories'), []);
});

const throughSchema = (state, body, handler) => {
    const { createFamilyMemory } = require('../src/shared/validation/schemas');
    return call(state, async (req, res) => {
        let passed = false;
        createFamilyMemory(req, res, () => { passed = true; });
        if (passed) await handler(req, res);
    }, 20, { body });
};

test('chọn 101 hay 500 người đọc đều ghi đủ; 501 người trả 400 và không tạo kỷ niệm', async () => {
    for (const total of [101, 500, 501]) {
        const state = setup();
        const readers = Array.from({ length: total }, (_, index) => ({ account_id: 1000 + index, person_id: 5000 + index }));
        const res = await throughSchema(state, { title: 'Nhiều người', visibility: 'selected', readers }, memories.createFamilyMemory);
        const [{ stored }] = state.all('SELECT COUNT(*) AS stored FROM family_memory_readers');
        assert.equal(stored, total > 500 ? 0 : total);
        assert.equal(res.statusCode, total > 500 ? 400 : 200, JSON.stringify(res.body));
        if (total > 500) {
            assert.match(res.body.message, /người được đọc.*500/);
            assert.deepEqual(state.all('SELECT id FROM family_memories'), []);
        }
    }
});

test('ghi danh sách người đọc lỗi thì kỷ niệm cũng không được lưu', async (t) => {
    t.mock.method(console, 'error', () => {});
    const state = setup();
    state.fail = /INTO family_memory_readers/;
    const res = await call(state, memories.createFamilyMemory, 20, { body: { title: 'Dở dang', visibility: 'selected', readers: [{ account_id: 13 }] } });
    assert.equal(res.statusCode, 500);
    assert.deepEqual(state.all('SELECT id FROM family_memories'), []);
});
