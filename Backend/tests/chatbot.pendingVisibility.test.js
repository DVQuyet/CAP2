// Quyền xem đổi đúng lúc trợ lý đang chờ người dùng chọn: danh sách lựa chọn và người đã nhắc phải theo quyền HIỆN TẠI.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.GROQ_API_KEY = '';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const controller = require('../src/modules/chatbot/chatbotController');

const CLAN = 41;
const person = (id, name, gender, extra = {}) => {
    const parts = name.split(' ');
    return { id, clan_id: CLAN, display_name: name, surname: parts[0], middle_name: parts.slice(1, -1).join(' '), first_name: parts.at(-1), gender, generation: 2, is_living: 1, birth_date: '1950-01-01', ...extra };
};
// Ông Hòa (3) có bốn người vợ, ba người tên Cúc; bà Lê Thị Cúc chỉ có quan hệ này, bà Đỗ Thị Cúc còn là vợ ông Tư.
const PEOPLE = [
    person(3, 'Đinh Văn Hòa', 1), person(7, 'Lê Thị Cúc', 2), person(8, 'Đỗ Thị Cúc', 2), person(9, 'Ngô Văn Tư', 1), person(10, 'Trần Thị Cúc', 2),
    person(11, 'Phạm Thị Cúc', 2), person(12, 'Bùi Văn Sáu', 1), person(13, 'Võ Thị Đào', 2), person(1, 'Đinh Văn Quyết', 1, { generation: 3 }),
];
const family = (id, father, mother, visibility = 'public') => ({ id, clan_id: CLAN, father_id: father, mother_id: mother, relationship_status: 'active', union_type: 'marriage', visibility });
let people = PEOPLE;
let secret = 'public';
createMockDb(async (sql, params) => {
    if (/LEFT JOIN account_clans/.test(sql)) return [[{ clan_id: CLAN }]];
    if (/INFORMATION_SCHEMA/.test(sql)) return [[]];
    if (/FROM people p WHERE p\.clan_id = \? AND \( p\.display_name LIKE/.test(sql)) return [people.filter((row) => row.display_name.includes(String(params[1]).replaceAll('%', '')))];
    if (/FROM people p LEFT JOIN accounts a/.test(sql)) return [people];
    if (/^SELECT \* FROM families WHERE clan_id/.test(sql)) return [[family(1, 3, 7, secret), family(2, 3, 8, secret), family(3, 9, 8), family(4, 3, 10), family(5, 12, 11), family(6, 3, 13)]];
    if (/^SELECT \* FROM children/.test(sql)) return [[{ id: 1, family_id: 4, person_id: 1, child_type: 'biological', sort_order: 1 }]];
    if (/FROM people WHERE id = \?/.test(sql)) return [people.filter((row) => row.id === Number(params[0]))];
    if (/FROM people WHERE clan_id = \? AND id IN/.test(sql)) return [people.filter((row) => params.slice(1).map(Number).includes(row.id))];
    if (/FROM accounts a JOIN people p/.test(sql)) return [[{ id: 1 }]];
    return [[]];
});
const change = (next) => { if (next.secret) secret = next.secret; if (next.people) people = next.people; relationshipEngine.clearClanCache(CLAN); };

async function ask(message, sessionId, body = {}) {
    const res = mockRes();
    await controller.ask({ body: { message, clanId: CLAN, sessionId, ...body }, user: { id: 9, role_id: 3, role_name: 'member', person_id: 1, clan_id: CLAN }, app: { locals: {} } }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    return res.body;
}
test.beforeEach(() => change({ secret: 'public', people: PEOPLE }));

test('thu hẹp danh sách chờ chọn: người nay bị ẩn không còn trong lựa chọn', async () => {
    const first = await ask('Chồng của Cúc là ai?', 'thu-hep');
    assert.match(first.answer, /Lê Thị Cúc[\s\S]*Bạn muốn hỏi/);
    change({ secret: 'managers' });
    const next = await ask('sinh 1950', 'thu-hep');
    assert.doesNotMatch(JSON.stringify(next), /Lê Thị Cúc/);
    assert.match(next.answer, /Trần Thị Cúc[\s\S]*Bạn muốn hỏi/);
});

test('bấm đúng người nay bị ẩn: hỏi lại câu gốc theo quyền hiện tại', async () => {
    const first = await ask('Chồng của Cúc là ai?', 'bam-chon');
    const hidden = first.clarification.options.find((item) => item.label === 'Lê Thị Cúc');
    change({ secret: 'managers' });
    const next = await ask('Lê Thị Cúc', 'bam-chon', { clarificationChoice: hidden.id });
    assert.doesNotMatch(JSON.stringify(next), /Lê Thị Cúc|Đinh Văn Hòa[^"]*Đỗ Thị Cúc/);
    assert.equal(next.needsClarification, true);
});

test('lựa chọn là quan hệ nay đã ẩn (người đó vẫn còn trên cây): không trả lời tiếp theo quan hệ cũ', async () => {
    const first = await ask('Vợ của Đinh Văn Hòa sinh năm nào?', 'quan-he');
    const option = first.clarification.options.find((item) => item.label === 'Đỗ Thị Cúc');
    change({ secret: 'managers' });
    const next = await ask('Đỗ Thị Cúc', 'quan-he', { clarificationChoice: option.id });
    assert.doesNotMatch(next.answer, /Đỗ Thị Cúc|Lê Thị Cúc/);
});

test('quyền không đổi thì chọn như cũ; người khác vừa được thêm vào cây không làm mất lựa chọn', async () => {
    await ask('Chồng của Cúc là ai?', 'nhu-cu');
    change({ people: [...PEOPLE, person(20, 'Người Mới', 1)] });
    assert.match((await ask('Phạm Thị Cúc', 'nhu-cu')).answer, /Bùi Văn Sáu/);
});

test('đại từ: người nay bị ẩn không được nêu lại làm lựa chọn, không được hiểu là "bà ấy"', async () => {
    await ask('Lê Thị Cúc là ai?', 'dai-tu');
    change({ secret: 'managers' });
    for (const question of ['Ông ấy sinh năm nào?', 'Bà ấy sinh năm nào?', 'Còn chồng thì sao?']) {
        assert.doesNotMatch(JSON.stringify(await ask(question, 'dai-tu')), /Lê Thị Cúc/, question);
    }
});

test('chọn lại sau khi đã trả lời phải kiểm tra quyền trước khi dùng thứ tự cũ', async () => {
    const session = 'doi-lai-quyen';
    const first = await ask('Chồng của Cúc là ai?', session);
    const hidden = first.clarification.options.findIndex((item) => item.label === 'Lê Thị Cúc');
    assert.ok(hidden >= 0);
    assert.match((await ask('Phạm Thị Cúc', session)).answer, /Bùi Văn Sáu/);
    change({ secret: 'managers' });
    const next = await ask('Ý tôi là số ' + (hidden + 1), session);
    assert.doesNotMatch(JSON.stringify(next), /Lê Thị Cúc/);
    assert.match(next.answer, /Trần Thị Cúc[\s\S]*Bạn muốn hỏi/);
});

test('nhập sai số sau khi đổi quyền không hiện lại danh sách cũ', async () => {
    const session = 'sai-so-doi-quyen';
    assert.match((await ask('Chồng của Cúc là ai?', session)).answer, /Lê Thị Cúc/);
    change({ secret: 'managers' });
    const next = await ask('99', session);
    assert.doesNotMatch(JSON.stringify(next), /Lê Thị Cúc/);
    assert.match(next.answer, /Trần Thị Cúc[\s\S]*Bạn muốn hỏi/);
});
