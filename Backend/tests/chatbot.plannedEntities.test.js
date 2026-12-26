process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

// Kế hoạch do LLM lập trả entities là MẢNG tên. Trước đây handler quan hệ đọc ra undefined:
// yêu cầu treo (không phản hồi) hoặc câu trả lời có chữ "undefined". Các test dưới chạy /ask đầy đủ với planner giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const queryPlanner = require('../src/modules/chatbot/queryPlannerService');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const controller = require('../src/modules/chatbot/chatbotController');
const { normalizePlannedEntities, askedName, ASK_WHO_ANSWER } = require('../src/modules/chatbot/plannedEntities');
const { buildParentAnswer } = require('../src/modules/chatbot/parentAnswer');

const COLUMNS = ['id', 'clan_id', 'account_id', 'current_member_id', 'role', 'message', 'intent', 'metadata'];
// Ông Hòa (3) có vợ cả Lan (6) và vợ hai Cúc (7). Bình (5) được ghi là con của ông Hòa nhưng CHƯA ghi mẹ.
const people = [
    { id: 3, clan_id: 13, display_name: 'Đinh Văn Hòa', gender: 1, generation: 2, is_living: 0 },
    { id: 6, clan_id: 13, display_name: 'Trần Thị Lan', gender: 2, generation: 2, is_living: 0 },
    { id: 7, clan_id: 13, display_name: 'Lê Thị Cúc', gender: 2, generation: 2, is_living: 0 },
    { id: 5, clan_id: 13, display_name: 'Đinh Văn Bình', gender: 1, generation: 3, is_living: 1 },
    { id: 8, clan_id: 13, display_name: 'Phạm Thị Sen', gender: 2, generation: 3, is_living: 1 },
    { id: 9, clan_id: 13, display_name: 'Đinh Thị Na', gender: 2, generation: 4, is_living: 1 },
];
const families = [
    { id: 1, clan_id: 13, father_id: 3, mother_id: 6, relationship_status: 'active', union_type: 'marriage', visibility: 'public' },
    { id: 2, clan_id: 13, father_id: 3, mother_id: 7, relationship_status: 'active', union_type: 'marriage', visibility: 'public' },
    { id: 3, clan_id: 13, father_id: 3, mother_id: null, relationship_status: 'active', union_type: 'marriage', visibility: 'public' },
    { id: 4, clan_id: 13, father_id: 5, mother_id: 8, relationship_status: 'active', union_type: 'marriage', visibility: 'public' },
];
const children = [
    { id: 1, family_id: 3, person_id: 5, child_type: 'biological' },
    { id: 2, family_id: 4, person_id: 9, child_type: 'biological' },
];
const member = { id: 21, role_id: 3, role_name: 'member', person_id: 5 };

const mockClan = () => createMockDb(async (sql, params) => {
    if (/INFORMATION_SCHEMA\.TABLES/.test(sql)) return [params[0] === 'chatbot_messages' ? [{ 1: 1 }] : []];
    if (/INFORMATION_SCHEMA\.COLUMNS/.test(sql)) return [COLUMNS.map((name) => ({ COLUMN_NAME: name }))];
    if (/^SELECT COALESCE\(p.id, ac.person_id\)/.test(sql)) return [[{ person_id: 5 }]];
    if (/^SELECT p.id FROM accounts a JOIN people p/.test(sql)) return [[{ id: 5 }]];
    if (/LEFT JOIN account_clans/.test(sql)) return [[{ clan_id: 13 }]];
    if (/^SELECT \* FROM families WHERE clan_id/.test(sql)) return [families];
    if (/^SELECT \* FROM children WHERE family_id IN/.test(sql)) return [children];
    if (/FROM people p WHERE p\.clan_id = \? AND \( p\.display_name LIKE/.test(sql)) {
        const wanted = String(params.find((value) => typeof value === 'string' && value.includes('%')) || '').replace(/%/g, '');
        return [people.filter((person) => wanted && person.display_name.includes(wanted))];
    }
    if (/FROM people/.test(sql)) return [people];
    if (/^INSERT INTO chatbot_messages/.test(sql)) return [{ insertId: 43 }];
    return [[]];
});

const originalPlanQuery = queryPlanner.planQuery;
test.afterEach(() => { queryPlanner.planQuery = originalPlanQuery; });

// Gọi /ask với kế hoạch LLM cho trước; trả res sau khi handler chạy xong (kể cả khi nó không gửi gì).
async function askWithPlan(intent, entities) {
    mockClan();
    relationshipEngine.clearClanCache(13);
    queryPlanner.planQuery = async () => ({
        plan: { intent, confidence: 0.8, entities, ast: null, expression: null, subtype: null },
        planner: { source: 'llm_planner', accepted: true },
    });
    const res = mockRes();
    await controller.ask({ body: { message: 'cho hỏi chút nhé', clanId: 13 }, user: member }, res);
    return res;
}

test('find_relationship không có tên: hỏi lại thay vì treo yêu cầu', async () => {
    const res = await askWithPlan('find_relationship', []);
    assert.ok(res.body, 'phải có phản hồi');
    assert.equal(res.body.answer, ASK_WHO_ANSWER);
});

test('find_relationship có tên: trả quan hệ, không có chữ undefined', async () => {
    const res = await askWithPlan('find_relationship', ['Đinh Văn Hòa']);
    assert.match(res.body.answer, /Đinh Văn Hòa/);
    assert.doesNotMatch(JSON.stringify(res.body), /undefined/);
});

test('list_children và find_spouse nhận mảng tên từ LLM', async () => {
    const kids = await askWithPlan('list_children', ['Đinh Văn Bình']);
    assert.match(kids.body.answer, /Đinh Thị Na/);
    const spouse = await askWithPlan('find_spouse', ['Đinh Văn Bình']);
    assert.match(spouse.body.answer, /Phạm Thị Sen/);
    for (const res of [kids, spouse]) assert.doesNotMatch(JSON.stringify(res.body), /undefined/);
});

test('list_children và find_spouse không nêu tên: hiểu là hỏi về chính người hỏi', async () => {
    assert.match((await askWithPlan('list_children', [])).body.answer, /Đinh Thị Na/);
    assert.match((await askWithPlan('find_spouse', ['mình'])).body.answer, /Phạm Thị Sen/);
});

test('tên không có trong gia phả hoặc không nêu tên: không bao giờ in chữ undefined', async () => {
    const missing = await askWithPlan('find_spouse', ['Nguyễn Văn Không Có']);
    assert.match(missing.body.answer, /chưa tìm thấy thành viên khớp với "Nguyễn Văn Không Có"/);
    const status = await askWithPlan('child_status', []);
    assert.equal(status.body.answer, ASK_WHO_ANSWER);
    const junk = await askWithPlan('find_spouse', [null, { name: 'x' }, '  ']);
    assert.ok(junk.body, 'phải có phản hồi');
    for (const res of [missing, status, junk]) assert.doesNotMatch(JSON.stringify(res.body), /undefined/);
});

test('normalizePlannedEntities: chỉ đổi mảng của các ý định hỏi theo tên người', () => {
    const named = normalizePlannedEntities({ intent: 'find_spouse', entities: ['  Đinh Văn Bình ', '', null] });
    assert.deepEqual(named.entities, { source: 'named_person', targetName: ['Đinh Văn Bình'] });
    assert.deepEqual(normalizePlannedEntities({ intent: 'list_children', entities: [] }).entities.targetName, ['tôi']);
    assert.deepEqual(normalizePlannedEntities({ intent: 'find_relationship', entities: [] }).entities.targetName, []);
    const objectPlan = { intent: 'find_spouse', entities: { targetName: ['A'], rank: 'first' } };
    assert.equal(normalizePlannedEntities(objectPlan), objectPlan);
    const other = { intent: 'person_info', entities: ['Đinh Văn Bình'] };
    assert.equal(normalizePlannedEntities(other), other);
    assert.equal(askedName(undefined), '');
    assert.equal(askedName(['', 'Lan']), 'Lan');
});

test('hỏi mẹ khi gia phả chưa ghi mẹ: không gán vợ của cha làm mẹ', async () => {
    mockClan();
    relationshipEngine.clearClanCache(13);
    const parentResult = await relationshipEngine.getParentWithSpouseFallback(5, 'mother', { clanId: 13 });
    assert.equal(parentResult.parents.mother, null);
    assert.equal(parentResult.inferred, false);
    const { answer, people: listed } = buildParentAnswer({ parentType: 'mother', parentResult, subject: 'Đinh Văn Bình' });
    assert.deepEqual(listed, []);
    assert.match(answer, /chưa thấy dữ liệu mẹ của Đinh Văn Bình/);
    assert.match(answer, /Cha của Đinh Văn Bình là Đinh Văn Hòa/);
    assert.match(answer, /chưa có dữ liệu xác nhận/);
    assert.doesNotMatch(answer, /mẹ của Đinh Văn Bình là:/);
});

test('hỏi cha mẹ khi đã ghi đủ: trả đúng người được ghi', async () => {
    mockClan();
    relationshipEngine.clearClanCache(13);
    const parentResult = await relationshipEngine.getParentWithSpouseFallback(9, 'both', { clanId: 13 });
    const { answer, people: listed } = buildParentAnswer({ parentType: 'both', parentResult, subject: 'Đinh Thị Na' });
    assert.deepEqual(listed.map((person) => person.id), [5, 8]);
    assert.match(answer, /cha mẹ của Đinh Thị Na là: Đinh Văn Bình, Phạm Thị Sen\./);
});
