process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { createMockDb } = require('./helpers.mockDb');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const handlers = require('../src/modules/chatbot/dataIntentHandlers');
const visiblePeople = require('../src/modules/chatbot/visiblePeople');

// Ông Hòa (3) có vợ cả Lan (6) và vợ lẽ Cúc (7). Quan hệ với bà Cúc đặt "chỉ quản lý được xem",
// nên với thành viên thường bà Cúc không có trên cây. Bà Cúc còn sống và là người lớn tuổi nhất.
const people = [
    { id: 3, clan_id: 13, display_name: 'Đinh Văn Hòa', gender: 1, generation: 2, branch: 'Chi trưởng', is_living: 1, birth_date: '1940-05-01' },
    { id: 6, clan_id: 13, display_name: 'Trần Thị Lan', gender: 2, generation: 2, branch: 'Chi trưởng', is_living: 1, birth_date: '1945-02-10' },
    { id: 7, clan_id: 13, display_name: 'Lê Thị Cúc', gender: 2, generation: 2, branch: 'Chi thứ', is_living: 1, birth_date: '1935-09-09' },
    { id: 9, clan_id: 13, display_name: 'Đinh Văn An', gender: 1, generation: 3, branch: 'Chi trưởng', is_living: 1, birth_date: '1970-01-01' },
];
const families = [
    { id: 2, clan_id: 13, father_id: 3, mother_id: 6, relationship_status: 'active', union_type: 'marriage', visibility: 'public' },
    { id: 3, clan_id: 13, father_id: 3, mother_id: 7, relationship_status: 'active', union_type: 'concubine', visibility: 'managers' },
];
const children = [{ id: 1, family_id: 2, person_id: 9, child_type: 'biological' }];

// Bảng people đọc thẳng (không qua đồ thị) trả đủ 4 người, kể cả bà Cúc: đúng tình huống gây lộ trước đây.
const mockClan = () => createMockDb(async (sql) => {
    if (/FROM people p LEFT JOIN accounts a ON a\.person_id = p\.id\s+LEFT JOIN archived_members/.test(sql) || /GROUP BY p\.id/.test(sql)) return [people];
    if (/^SELECT \* FROM families WHERE clan_id/.test(sql)) return [families];
    if (/^SELECT \* FROM children WHERE family_id IN/.test(sql)) return [children];
    if (/FROM people/.test(sql)) return [people];
    return [[]];
});

const asMember = (fn) => relationshipEngine.runWithViewer({ canSeeSensitive: false }, fn);
const asManager = (fn) => relationshipEngine.runWithViewer({ canSeeSensitive: true }, fn);
const fresh = () => {
    mockClan();
    relationshipEngine.clearClanCache(13);
};
const stats = (metric, extra = {}) => handlers.handleStatsIntent({
    clanId: 13, message: '', parsed: { intent: 'statistics', entities: { metric, ...extra } }, context: {}, planner: null,
});

test('đếm thành viên: thành viên thường không đếm người bị ẩn, quản lý đếm đủ', async () => {
    fresh();
    assert.match((await asMember(() => stats('member_count'))).answer, /có 3 thành viên/);
    fresh();
    assert.match((await asManager(() => stats('member_count'))).answer, /có 4 thành viên/);
});

test('người lớn tuổi nhất: không nêu tên người bị ẩn với thành viên thường', async () => {
    fresh();
    const member = await asMember(() => stats('oldest_living'));
    assert.match(member.answer, /Đinh Văn Hòa/);
    assert.doesNotMatch(JSON.stringify(member), /Cúc/);
    fresh();
    assert.match((await asManager(() => stats('oldest_living'))).answer, /Lê Thị Cúc/);
});

test('đếm nam nữ, số chi và số người theo đời đều tính trên phần được thấy', async () => {
    fresh();
    assert.match((await asMember(() => stats('gender_count'))).answer, /2 nam và 1 nữ/);
    fresh();
    assert.match((await asMember(() => stats('branch_count'))).answer, /có 1 chi\/nhánh/);
    fresh();
    assert.match((await asMember(() => stats('member_count', { generation: 2 }))).answer, /Đời thứ 2 hiện có 2 thành viên/);
    fresh();
    assert.match((await asManager(() => stats('branch_count'))).answer, /có 2 chi\/nhánh/);
});

test('hỏi "có ai tên Cúc không": thành viên thường nhận câu không tìm thấy', async () => {
    fresh();
    const exists = (name) => handlers.handlePersonExistsIntent({ clanId: 13, parsed: { intent: 'person_exists', entities: { rawName: name } }, planner: null });
    const member = await asMember(() => exists('Lê Thị Cúc'));
    assert.match(member.answer, /Không tìm thấy/);
    assert.deepStrictEqual(member.people, []);
    fresh();
    assert.match((await asManager(() => exists('Lê Thị Cúc'))).answer, /^Có\./);
});

test('người cùng đời lấy từ phần được thấy và không kể chính người hỏi', async () => {
    fresh();
    const memberList = await asMember(async () => visiblePeople.peopleOfGeneration(await visiblePeople.loadVisiblePeople(13), 2, 3));
    assert.deepStrictEqual(memberList.map((person) => person.id), [6]);
    fresh();
    const managerList = await asManager(async () => visiblePeople.peopleOfGeneration(await visiblePeople.loadVisiblePeople(13), 2, 3));
    assert.deepStrictEqual(managerList.map((person) => person.id), [7, 6]);
});

test('hàm thuần: thống kê theo đời, người nhỏ tuổi nhất, bỏ người thiếu ngày sinh', () => {
    const rows = visiblePeople.generationStats(people);
    assert.deepStrictEqual(rows.map((row) => [row.generation, row.count, row.male_count, row.female_count]), [[2, 3, 1, 2], [3, 1, 1, 0]]);
    assert.strictEqual(visiblePeople.extremeLiving(people, 'youngest').id, 9);
    assert.strictEqual(visiblePeople.extremeLiving([{ id: 1, is_living: 1, birth_date: null }], 'oldest'), null);
    assert.strictEqual(visiblePeople.extremeLiving([{ id: 1, is_living: 0, birth_date: '1900-01-01' }], 'oldest'), null);
});
