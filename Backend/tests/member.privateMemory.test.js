// Quyết định 26/12: kỷ niệm riêng tư chỉ chủ đọc được (quản lý và admin cũng không), không qua duyệt, và có hạn mức lưu.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const memories = require('../src/modules/member/memberMemory.controller');
const moderation = require('../src/modules/manager/moderation.service');
const { getPrivateMemoryUsage } = require('../src/modules/manager/memoryUsage.service');
const { readQuota } = require('../src/modules/member/privateMemoryQuota.service');
const { canRead } = require('../src/shared/utils/mediaAccess');

const MB = 1024 * 1024;
const MEMBER = { id: 12, role_id: 3 };
const MANAGER = { id: 20, role_id: 2 };
const ADMIN = { id: 1, role_id: 1 };

function setup() {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec(`CREATE TABLE media_files (id INTEGER PRIMARY KEY, owner_account_id INT, clan_id INT, usage_type TEXT DEFAULT 'other',
            original_filename TEXT, file_size_bytes INT);
        CREATE TABLE fund_campaigns (id INTEGER PRIMARY KEY, clan_id INT, qr_code_media_id INT);
        CREATE TABLE event_contributions (id INTEGER PRIMARY KEY, clan_id INT, person_id INT, evidence_media_id INT);
        CREATE TABLE event_costs (id INTEGER PRIMARY KEY, clan_id INT, evidence_media_id INT);`);
    state.insert('accounts', { id: 1, email: 'admin@example.test', role_id: 1 });
    return state;
}
const file = (state, id, bytes = MB, owner = 12) => {
    state.insert('media_files', { id, owner_account_id: owner, clan_id: 3, original_filename: `bi-mat-${id}.jpg`, file_size_bytes: bytes });
    return { owner_account_id: owner, clan_id: 3, usage_type: 'other' };
};
const memory = (state, row) => state.insert('family_memories', { clan_id: 3, author_account_id: 12, author_person_id: 112, title: 'Riêng', ...row });
const titlesFor = async (state, accountId) => (await call(state, memories.getFamilyMemories, accountId, { query: { includeOwnPending: '1' } }))
    .body.memories.map((row) => row.title);

test('thành viên tạo kỷ niệm riêng tư: lưu ngay không qua duyệt, quản lý không thấy trong danh sách và không được báo', async () => {
    const state = setup();
    const events = [];
    const res = await call(state, memories.createFamilyMemory, 12, { body: { title: 'Nhật ký', content: 'bí mật', visibility: 'private' }, events });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.status, 'approved');
    assert.deepEqual(events, []);
    assert.deepEqual(state.all('SELECT * FROM notifications'), []);
    assert.deepEqual(await titlesFor(state, 12), ['Nhật ký']);
    assert.deepEqual(await titlesFor(state, 20), []);
    assert.deepEqual(await titlesFor(state, 13), []);
});

test('quản lý không sửa, không đổi chế độ, không xóa được kỷ niệm riêng tư của người khác (404)', async () => {
    const state = setup();
    memory(state, { id: 1, visibility: 'private', content: 'bí mật' });
    for (const body of [{ visibility: 'clan' }, { title: 'Đổi' }]) {
        const res = await call(state, memories.updateFamilyMemory, 20, { params: { id: 1 }, body });
        assert.equal(res.statusCode, 404, JSON.stringify(res.body));
    }
    assert.equal((await call(state, memories.deleteFamilyMemory, 20, { params: { id: 1 } })).statusCode, 404);
    assert.deepEqual(state.all('SELECT title, visibility FROM family_memories'), [{ title: 'Riêng', visibility: 'private' }]);
    assert.equal((await call(state, memories.deleteFamilyMemory, 12, { params: { id: 1 } })).statusCode, 200);
});

test('tệp của kỷ niệm riêng tư: chỉ chủ tải được; quản lý cùng họ và admin đều bị chặn', async () => {
    const state = setup();
    const byId = file(state, 501);
    const byUrl = file(state, 502);
    memory(state, { id: 1, visibility: 'private', media_id: 501 });
    memory(state, { id: 2, visibility: 'private', media_url: '/api/media/502?k=abc' });
    memory(state, { id: 3, visibility: 'private', media_url: '/uploads/memories/cu.jpg' });
    for (const [resource, row] of [[{ mediaId: 501 }, byId], [{ mediaId: 502 }, byUrl], [{ upload: 'memories/cu.jpg' }, null]]) {
        assert.equal(await canRead(MANAGER, resource, row), false, `quản lý ${JSON.stringify(resource)}`);
        assert.equal(await canRead(ADMIN, resource, row), false, `admin ${JSON.stringify(resource)}`);
        assert.equal(await canRead({ id: 13, role_id: 3 }, resource, row), false);
        assert.equal(await canRead(MEMBER, resource, row), true, `chủ ${JSON.stringify(resource)}`);
    }
});

test('tệp của kỷ niệm không riêng tư vẫn như cũ: quản lý cùng họ và admin tải được', async () => {
    const state = setup();
    const row = file(state, 501);
    memory(state, { id: 1, visibility: 'clan', status: 'pending', media_id: 501 });
    assert.equal(await canRead(MANAGER, { mediaId: 501 }, row), true);
    assert.equal(await canRead(ADMIN, { mediaId: 501 }, row), true);
});

test('kỷ niệm riêng tư còn "chờ duyệt" từ trước: không hiện ở trang duyệt, duyệt hay từ chối đều 404', async () => {
    const state = setup();
    memory(state, { id: 1, visibility: 'private', status: 'pending', content: 'bí mật' });
    memory(state, { id: 2, visibility: 'clan', status: 'pending', title: 'Chung' });
    const listed = await moderation.getPendingMemories(MANAGER, {}, {});
    assert.deepEqual(listed.body.memories.map((row) => row.title), ['Chung']);
    assert.equal((await moderation.approveMemory(MANAGER, { id: 1 }, null, null)).status, 404);
    assert.equal((await moderation.rejectMemory(MANAGER, { id: 1 }, { reason: 'x' }, null)).status, 404);
    assert.equal(state.all('SELECT status FROM family_memories WHERE id = 1')[0].status, 'pending');
});

test('kỷ niệm riêng tư còn "chờ duyệt" từ trước: chủ vẫn thấy và hiện như đã lưu, không cần migration', async () => {
    const state = setup();
    memory(state, { id: 1, visibility: 'private', status: 'pending', title: 'Cũ' });
    const own = await call(state, memories.getFamilyMemories, 12);
    assert.deepEqual(own.body.memories.map((row) => [row.title, row.status]), [['Cũ', 'approved']]);
    assert.deepEqual(await titlesFor(state, 20), []);
});

test('thành viên mở kỷ niệm riêng tư ra cho họ thì phải qua duyệt; chuyển về riêng tư thì hết chờ duyệt', async () => {
    const state = setup();
    memory(state, { id: 1, visibility: 'private', status: 'approved' });
    const opened = await call(state, memories.updateFamilyMemory, 12, { params: { id: 1 }, body: { visibility: 'clan' } });
    assert.equal(opened.body.status, 'pending', JSON.stringify(opened.body));
    assert.deepEqual(await titlesFor(state, 13), []);
    const closed = await call(state, memories.updateFamilyMemory, 12, { params: { id: 1 }, body: { visibility: 'private' } });
    assert.equal(closed.body.status, 'approved', JSON.stringify(closed.body));
    assert.equal(state.all('SELECT status FROM family_memories')[0].status, 'approved');
});

test('hạn mức đọc từ biến môi trường, mặc định 10 tệp và 20 MB', () => {
    assert.deepEqual(readQuota({}), { maxFiles: 10, maxBytes: 20 * MB });
    assert.deepEqual(readQuota({ PRIVATE_MEMORY_MAX_FILES: '3', PRIVATE_MEMORY_MAX_MB: '5' }), { maxFiles: 3, maxBytes: 5 * MB });
    assert.deepEqual(readQuota({ PRIVATE_MEMORY_MAX_FILES: 'abc', PRIVATE_MEMORY_MAX_MB: '-1' }), { maxFiles: 10, maxBytes: 20 * MB });
});

test('tệp thứ 11 của kỷ niệm riêng tư bị từ chối kèm mã PRIVATE_MEMORY_QUOTA và số đã dùng; không riêng tư thì không tính', async () => {
    const state = setup();
    for (let id = 1; id <= 10; id += 1) {
        file(state, 500 + id, 1000);
        memory(state, { id, visibility: 'private', media_id: 500 + id });
    }
    file(state, 600, 1000);
    const res = await call(state, memories.createFamilyMemory, 12, { body: { title: 'Thứ 11', visibility: 'private', media_id: 600 } });
    assert.equal(res.statusCode, 409, JSON.stringify(res.body));
    assert.equal(res.body.code, 'PRIVATE_MEMORY_QUOTA');
    assert.deepEqual(res.body.quota, { used_files: 10, used_bytes: 10000, max_files: 10, max_bytes: 20 * MB });
    assert.equal(state.all('SELECT COUNT(*) AS n FROM family_memories')[0].n, 10);

    assert.equal((await call(state, memories.createFamilyMemory, 12, { body: { title: 'Chữ', content: 'x', visibility: 'private' } })).statusCode, 200);
    assert.equal((await call(state, memories.createFamilyMemory, 12, { body: { title: 'Chung', media_id: 600 } })).statusCode, 200);
    const own = await call(state, memories.getPrivateMemoryQuota, 12);
    assert.deepEqual(own.body.quota, { used_files: 10, used_bytes: 10000, max_files: 10, max_bytes: 20 * MB });
    assert.equal((await call(state, memories.createFamilyMemory, 13, { body: { title: 'Của 13', visibility: 'private', media_id: 600 } })).statusCode, 200,
        'hạn mức tính riêng từng tài khoản');
});

test('tổng dung lượng: vừa đủ 20 MB thì được, vượt thì từ chối; đổi kỷ niệm có tệp sang riêng tư cũng bị tính', async () => {
    const state = setup();
    file(state, 501, 19 * MB);
    memory(state, { id: 1, visibility: 'private', media_id: 501 });
    file(state, 502, 2 * MB);
    file(state, 503, MB);
    const over = await call(state, memories.createFamilyMemory, 12, { body: { title: 'Quá', visibility: 'private', media_url: '/api/media/502?k=abc' } });
    assert.equal(over.statusCode, 409, JSON.stringify(over.body));
    assert.equal(over.body.quota.used_bytes, 19 * MB);

    memory(state, { id: 2, visibility: 'clan', media_id: 502 });
    const moved = await call(state, memories.updateFamilyMemory, 12, { params: { id: 2 }, body: { visibility: 'private' } });
    assert.equal(moved.statusCode, 409, JSON.stringify(moved.body));
    assert.equal(moved.body.code, 'PRIVATE_MEMORY_QUOTA');
    assert.equal(state.all('SELECT visibility FROM family_memories WHERE id = 2')[0].visibility, 'clan');

    const fits = await call(state, memories.createFamilyMemory, 12, { body: { title: 'Vừa', visibility: 'private', media_id: 503 } });
    assert.equal(fits.statusCode, 200, JSON.stringify(fits.body));
});

test('quản lý chỉ xem được mức dùng của từng thành viên trong họ mình: số tệp và số byte, không nội dung, không tên tệp', async () => {
    const state = setup();
    file(state, 501, 3 * MB);
    file(state, 502, MB);
    memory(state, { id: 1, visibility: 'private', media_id: 501, content: 'bí mật', original_filename: 'bi-mat.jpg' });
    memory(state, { id: 2, visibility: 'private', media_id: 502 });
    memory(state, { id: 3, visibility: 'private', content: 'chỉ chữ' });
    memory(state, { id: 4, visibility: 'clan', media_id: 502 });
    state.insert('family_memories', { id: 5, clan_id: 7, author_account_id: 70, author_person_id: 170, title: 'Họ khác', visibility: 'private', media_id: 501 });

    const result = await getPrivateMemoryUsage(MANAGER, {});
    assert.deepEqual(result.body, {
        success: true,
        limits: { max_files: 10, max_bytes: 20 * MB },
        members: [{ account_id: 12, person_id: 112, display_name: 'Người Mười Hai', files: 2, bytes: 4 * MB }],
    });
    assert.equal((await getPrivateMemoryUsage(ADMIN, {})).status, 400);
    assert.equal((await getPrivateMemoryUsage(ADMIN, { clan_id: '7' })).body.members[0].account_id, 70);
});

test('AI viết tiểu sử và ngữ cảnh trợ lý không đọc kỷ niệm riêng tư, kể cả của chính người được viết', async () => {
    const state = setup();
    memory(state, { id: 1, visibility: 'private', status: 'approved', title: 'Bí mật', approved_at: '2026-12-01 00:00:00' });
    memory(state, { id: 2, visibility: 'clan', status: 'approved', title: 'Chung', approved_at: '2026-12-01 00:00:00' });
    const { loadMemoriesAndEvents } = require('../src/modules/ai/ai.repository');
    const { memoryRows } = await loadMemoriesAndEvents(112, 3);
    assert.deepEqual(memoryRows.map((row) => row.title), ['Chung']);

    const source = require('node:fs').readFileSync(require.resolve('../src/modules/chatbot/openMemories.js'), 'utf8');
    const [openSql] = source.match(/const OPEN_SQL = `[^`]*`/) || [];
    assert.match(openSql || '', /COALESCE\(visibility, 'clan'\) = 'clan'/, 'trợ lý chỉ lấy kỷ niệm cả họ');
    assert.match(source, /FROM family_memories\s+WHERE \$\{OPEN_SQL\}/, 'câu lấy kỷ niệm phải dùng điều kiện đó');
});
