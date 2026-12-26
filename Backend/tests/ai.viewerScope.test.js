// Dữ kiện đưa cho AI không được rộng hơn những gì người hỏi tự xem được trên lịch và bảng tin.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const groqClient = require('../src/modules/chatbot/groqClient');
const ai = require('../src/modules/ai/ai.controller');
const { loadMemoriesAndEvents } = require('../src/modules/ai/ai.repository');

const person = (id, name) => ({ id, display_name: name, is_living: 1, birth_date: '2000-02-29', birth_date_precision: 'exact' });

function setupCalendar({ visibility = 'managers', creator = 50 } = {}) {
    const prompts = [];
    groqClient.isGroqConfigured = () => true;
    groqClient.callGroq = async (_system, user) => { prompts.push(user); return '{"title":"Chúc mừng","content":"Chúc mừng sinh nhật."}'; };
    createMockDb((sql) => {
        if (/FROM accounts a/.test(sql)) return [[{ account_id: 9, clan_id: 4 }]];
        if (/FROM people WHERE clan_id/.test(sql)) return [[person(1, 'Trần Văn Lực'), person(2, 'Lê Thị Kín')]];
        if (/FROM families WHERE clan_id/.test(sql)) return [[{ id: 1, father_id: 1, mother_id: 2, visibility }]];
        if (/FROM calendar_events WHERE id/.test(sql)) {
            return [[{ id: 8, clan_id: 4, person_id: 2, creator_account_id: creator, title: 'Giỗ bà Lê Thị Kín', event_date: '2028-02-10', type: 'death_anniversary', visibility: 'global' }]];
        }
        return [[]];
    });
    return prompts;
}

async function draft(roleId, eventId) {
    const res = mockRes();
    await ai.generatePostDraftAI({ user: { id: 9, role_id: roleId }, body: { event_id: eventId }, headers: {}, params: {}, query: {} }, res);
    return res;
}

test('thành viên thường không soạn được bài về sinh nhật hay lịch gắn với người bị ẩn trên cây', async () => {
    for (const eventId of ['birthday-2-2028', '8']) {
        const prompts = setupCalendar();
        const res = await draft(3, eventId);
        assert.equal(res.statusCode, 404, eventId);
        assert.doesNotMatch(JSON.stringify(res.body), /Kín/);
        assert.equal(prompts.length, 0, 'không gửi dữ kiện cho AI');
    }
});

test('người không bị ẩn, quản lý, hoặc lịch do chính mình tạo thì vẫn soạn được', async () => {
    setupCalendar();
    assert.match((await draft(3, 'birthday-1-2028')).body.facts_used.join(), /Trần Văn Lực/);
    assert.match((await draft(2, 'birthday-2-2028')).body.facts_used.join(), /Lê Thị Kín/);
    setupCalendar({ creator: 9 });
    assert.equal((await draft(3, '8')).statusCode, 200);
    setupCalendar({ visibility: 'public' });
    assert.equal((await draft(3, 'birthday-2-2028')).statusCode, 200);
});

test('tiểu sử không lấy kỷ niệm chưa tới giờ công khai, chờ duyệt hoặc không chia sẻ cả họ', async (t) => {
    const sqlite = new DatabaseSync(':memory:');
    t.after(() => sqlite.close());
    // DB chạy UTC: 23:30 ngày 25/12 là 06:30 ngày 26/12 giờ Việt Nam. Không khai NOW(): câu nào còn so với NOW() sẽ lỗi ngay.
    sqlite.function('UTC_TIMESTAMP', () => '2026-12-25 23:30:00');
    sqlite.function('ADD_HOURS', (time, hours) => new Date(Date.parse(`${time.replace(' ', 'T')}Z`) + hours * 3600000)
        .toISOString().slice(0, 19).replace('T', ' '));
    const toSqlite = (sql) => sql.replace(/DATE_ADD\((.+?), INTERVAL (\d+) HOUR\)/g, 'ADD_HOURS($1, $2)');
    sqlite.exec(`CREATE TABLE family_memories (id INTEGER PRIMARY KEY, clan_id, author_person_id, title, content, status, visibility, scheduled_publish_at, approved_at);
        INSERT INTO family_memories (clan_id, author_person_id, title, status, visibility, scheduled_publish_at, approved_at) VALUES
        (3, 5, 'Đăng ngay', 'approved', 'clan', NULL, '2026-12-01'),
        (3, 5, 'Đã tới giờ', 'approved', 'clan', '2026-12-26 06:00:00', '2026-12-02'),
        (3, 5, 'Hẹn 17 giờ', 'approved', 'clan', '2026-12-26 17:00:00', '2026-12-03'),
        (3, 5, 'Chờ duyệt', 'pending', 'clan', NULL, NULL),
        (3, 5, 'Riêng tư', 'approved', 'private', NULL, '2026-12-04'),
        (3, 5, 'Chọn người đọc', 'approved', 'selected', NULL, '2026-12-05'),
        (7, 5, 'Họ khác', 'approved', 'clan', NULL, '2026-12-06')`);
    createMockDb((sql, params) => (/FROM family_memories/.test(sql) ? [sqlite.prepare(toSqlite(sql)).all(...params)] : [[]]));
    const { memoryRows } = await loadMemoriesAndEvents(5, 3);
    assert.deepEqual(memoryRows.map((row) => row.title), ['Đã tới giờ', 'Đăng ngay']);
});
