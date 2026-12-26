// Tìm tên gần đúng dùng danh sách người của đồ thị dòng họ (đã cache, đã lọc quyền), không đọc lại cả bảng people mỗi câu.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const memberSearch = require('../src/modules/chatbot/memberSearchService');
const { handlePersonExistsIntent } = require('../src/modules/chatbot/dataIntentHandlers');

const CLAN = 21;
const people = [
    { id: 1, clan_id: CLAN, display_name: 'Đinh Văn Hòa', first_name: 'Hòa', gender: 1, generation: 1 },
    { id: 2, clan_id: CLAN, display_name: 'Lê Thị Cúc', first_name: 'Cúc', gender: 2, generation: 1 },
    { id: 3, clan_id: CLAN, display_name: 'Trần Thị Lan', first_name: 'Lan', gender: 2, generation: 1 },
];
// Bà Cúc chỉ nối vào cây qua quan hệ "chỉ quản lý xem" nên thành viên thường không thấy.
const families = [
    { id: 1, clan_id: CLAN, father_id: 1, mother_id: 3, visibility: 'public' },
    { id: 2, clan_id: CLAN, father_id: 1, mother_id: 2, visibility: 'managers' },
];

function setup() {
    relationshipEngine.clearClanCache(CLAN);
    return createMockDb(async (sql, params) => {
        if (/am\.id IS NULL/.test(sql)) return [people.map((row) => ({ ...row }))];
        if (/^SELECT \* FROM families/.test(sql)) return [families];
        if (/r\.role_name AS role_name/.test(sql)) return [Number(params[0]) === 3 ? [{ role_name: 'member' }] : []];
        return [[]];
    });
}
const wholeClanReads = (mock) => mock.find(/FROM people p .*WHERE p\.clan_id = \? ORDER BY p\.generation/).length;
const as = (canSeeSensitive, fn) => relationshipEngine.runWithViewer({ canSeeSensitive }, fn);
const exists = (name) => handlePersonExistsIntent({ clanId: CLAN, parsed: { intent: 'person_exists', entities: { rawName: name } }, planner: {} });

test('gõ sai chính tả vẫn tìm ra người (để hỏi lại, không tự nhận), không đọc lại toàn bộ people', async () => {
    const mock = setup();
    const found = await as(false, () => memberSearch.resolvePerson({ clanId: CLAN, names: ['Trần Thị Lann'] }));
    assert.equal(found.status, 'ambiguous');
    assert.equal(found.near, true);
    assert.deepEqual(found.candidates.map(({ id, clan_id: clan, nearMatch }) => [id, clan, nearMatch]), [[3, CLAN, true]]);
    await as(false, () => memberSearch.resolvePerson({ clanId: CLAN, names: ['Đinh Văn Hoaf'] }));
    assert.equal(wholeClanReads(mock), 0);
    assert.equal(mock.find(/am\.id IS NULL/).length, 1, 'đồ thị chỉ nạp một lần');
});

test('người bị ẩn với người hỏi không tìm ra được, kể cả gần đúng; quản lý thì thấy', async () => {
    setup();
    const search = () => memberSearch.resolvePerson({ clanId: CLAN, names: ['Lê Thị Cúcc'] });
    assert.equal((await as(false, search)).status, 'not_found');
    assert.deepEqual((await as(true, search)).candidates.map((item) => item.id), [2]);
    assert.match((await as(false, () => exists('Cúc'))).answer, /^Không tìm thấy/);
    assert.match((await as(true, () => exists('Cúc'))).answer, /^Có\. Lê Thị Cúc/);
});

test('người tìm được mang đủ độ chính xác của ngày và ngày giỗ âm như trong đồ thị', async () => {
    relationshipEngine.clearClanCache(CLAN);
    const narrow = { id: 1, clan_id: CLAN, display_name: 'Đinh Văn Hòa', first_name: 'Hòa', death_date: '1950-01-01' };
    const full = { ...narrow, gender: 1, generation: 1, death_date_precision: 'year', death_anniversary_lunar: '03-10' };
    createMockDb(async (sql) => {
        if (/am\.id IS NULL/.test(sql)) return [[full]];
        if (/p\.display_name LIKE/.test(sql)) return [[narrow]];
        return [[]];
    });
    const { person } = await as(true, () => memberSearch.resolvePerson({ clanId: CLAN, names: ['Đinh Văn Hòa'] }));
    assert.equal(person.death_date_precision, 'year');
    assert.equal(person.death_anniversary_lunar, '03-10');
});

test('"có ai tên X không": lấy từ đồ thị, vẫn nêu vai trò tài khoản của người tìm được', async () => {
    const mock = setup();
    const { answer } = await as(false, () => exists('Lan'));
    assert.equal(answer, 'Có. Trần Thị Lan có trong gia phả. Người này thuộc đời thứ 1, vai trò member.');
    assert.equal(wholeClanReads(mock), 0);
});
