// Trợ lý chỉ kể kỷ niệm cả họ đang đọc được: không kể trước giờ hẹn, không kể bài riêng tư, chọn người đọc, chờ duyệt.
// Chạy câu SQL thật trên SQLite trong bộ nhớ.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const { loadChatbotContext } = require('../src/modules/chatbot/chatbotContext');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const { filterHistoryRows } = require('../src/modules/chatbot/chatbotHistoryMetadata');

const MEMBER = { id: 12, role_id: 3, person_id: 112 };
const memory = (id, title, extra = {}) => ({ id, clan_id: 3, author_account_id: 20, title, content: `Chuyện ${title}`, created_at: `2026-12-0${id} 08:00:00`, ...extra });

// 10:00 ngày 26/12 giờ Việt Nam. NOW() của DB chạy giờ UTC (TiDB) hay +7 đều phải ra cùng kết quả.
function setup(t, dbOffsetHours, now = '2026-12-26T03:00:00Z') {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(now) });
    const state = seedTwoClans(createSqliteDb({ dbOffsetHours }));
    state.sqlite.exec('ALTER TABLE people ADD COLUMN branch TEXT');
    // Đồ thị quan hệ không liên quan ở đây: dòng họ không ẩn quan hệ nào.
    t.mock.method(relationshipEngine, 'loadClanGraph', async () => ({ people: new Map(), families: new Map(), adjacency: new Map() }));
    state.insert('family_memories',
        memory(1, 'Đã mở'),
        memory(2, 'Hẹn đã tới giờ', { scheduled_publish_at: '2026-12-26 09:59:00' }),
        memory(3, 'Hẹn trưa nay', { scheduled_publish_at: '2026-12-26 12:00:00' }),
        memory(4, 'Riêng tư', { visibility: 'private' }),
        memory(5, 'Chọn người đọc', { visibility: 'selected' }),
        memory(6, 'Chờ duyệt', { status: 'pending' }),
        memory(7, 'Bị từ chối', { status: 'rejected' }),
        memory(8, 'Họ khác', { clan_id: 7 }));
    state.insert('family_memory_readers', { memory_id: 5, clan_id: 3, reader_account_id: 13, reader_person_id: 113 });
    return state;
}
const titles = async () => (await loadChatbotContext({ clanId: 3, currentMemberId: 112, user: MEMBER })).recentMemories.map((row) => row.title).sort();

for (const offset of [0, 7]) {
    test(`kỷ niệm đưa vào trợ lý chỉ gồm bài cả họ đọc được, đồng hồ DB UTC+${offset}`, async (t) => {
        setup(t, offset);
        assert.deepEqual(await titles(), ['Hẹn đã tới giờ', 'Đã mở'].sort());
    });
}

test('qua giờ hẹn (giờ Việt Nam) thì trợ lý kể được', async (t) => {
    setup(t, 0, '2026-12-26T05:00:00Z');
    assert.ok((await titles()).includes('Hẹn trưa nay'));
});

const told = (id, ...items) => ({
    id, sender: 'bot', intent: 'memories_stories', message: items.map((item) => `${item.title}: ${item.content}`).join('\n'),
    metadata: { answer: 'x', resolvedData: { type: 'memories', data: items } },
});

test('câu kể kỷ niệm trong lịch sử: bài nay đã riêng tư hoặc đã xóa thì không hiện lại; bài còn mở giữ nguyên', async (t) => {
    const state = setup(t, 0);
    const open = { title: 'Đã mở', content: 'Chuyện Đã mở' };
    const rows = [
        told(1, open), told(2, open, { title: 'Riêng tư', content: 'Chuyện Riêng tư' }),
        { id: 3, sender: 'user', intent: 'memories_stories', message: 'Kể kỷ niệm đi', metadata: null },
        { id: 4, sender: 'bot', intent: 'memories_stories', message: 'Hiện chưa có kỷ niệm', metadata: { resolvedData: { data: [] } } },
    ];
    const read = () => filterHistoryRows(MEMBER, 3, rows, 112);
    const first = await read();
    assert.equal(first[0].message, rows[0].message);
    assert.match(first[1].message, /không còn hiển thị/);
    assert.doesNotMatch(JSON.stringify(first[1]), /Riêng tư/);
    assert.equal(first[2].message, 'Kể kỷ niệm đi');
    assert.equal(first[3].message, 'Hiện chưa có kỷ niệm');

    state.all('DELETE FROM family_memories WHERE id = 1 RETURNING id');
    assert.match((await read())[0].message, /không còn hiển thị/);
});
