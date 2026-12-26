// Quan hệ chuyển sang "chỉ quản lý thấy" sau khi đã trò chuyện: lịch sử cũ đọc lại phải theo quyền HIỆN TẠI.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const controller = require('../src/modules/chatbot/chatbotController');
const { loadChatbotContext, restoreMemoryFromHistory } = require('../src/modules/chatbot/chatbotContext');

const CLAN = 31;
const COLUMNS = ['id', 'conversation_id', 'clan_id', 'account_id', 'current_member_id', 'role', 'message', 'intent', 'metadata', 'created_at', 'hidden_at'];
const person = (id, name, gender) => ({ id, clan_id: CLAN, display_name: name, gender, generation: 2, is_living: 1 });
// Ông Hòa (3): vợ Lan (6), vợ lẽ Cúc (7, chỉ có quan hệ này) và Mơ (8, còn ở lại cây vì có chồng khác là Tư).
const PEOPLE = [person(3, 'Đinh Văn Hòa', 1), person(6, 'Trần Thị Lan', 2), person(7, 'Lê Thị Cúc', 2), person(8, 'Vũ Thị Mơ', 2), person(9, 'Đỗ Văn Tư', 1)];
const family = (id, father, mother, visibility) => ({ id, clan_id: CLAN, father_id: father, mother_id: mother, relationship_status: 'active', union_type: 'marriage', visibility });
const answer = (id, text, ids, extra = {}) => ({ id, role: 'assistant', sender: 'bot', message: text, intent: 'find_spouse', metadata: { answer: text, personIds: ids, pathPeople: ids.map((item) => ({ id: item, name: PEOPLE.find((row) => row.id === item).display_name })), pathNodes: ids, ...extra } });

const MESSAGES = [
    { id: 1, role: 'user', sender: 'user', message: 'Lê Thị Cúc là gì của Đinh Văn Hòa?', metadata: null },
    answer(2, 'Lê Thị Cúc là vợ của Đinh Văn Hòa.', [3, 7], { turn: { question: 'q', subject: { id: 7, name: 'Lê Thị Cúc' }, answerPeople: [] } }),
    answer(3, 'Vũ Thị Mơ là vợ của Đinh Văn Hòa.', [3, 8]),
    answer(4, 'Trần Thị Lan là vợ của Đinh Văn Hòa.', [3, 6]),
];

function setup(visibility, messages = MESSAGES) {
    const families = [family(1, 3, 6, 'public'), family(2, 3, 7, visibility), family(4, 9, 8, 'public'), family(3, 3, 8, visibility)];
    createMockDb(async (sql, params) => {
        if (/INFORMATION_SCHEMA\.TABLES/.test(sql)) return [params[0] === 'chatbot_messages' ? [{ 1: 1 }] : []];
        if (/INFORMATION_SCHEMA\.COLUMNS/.test(sql)) return [COLUMNS.map((name) => ({ COLUMN_NAME: name }))];
        if (/^SELECT COALESCE\(p.id, ac.person_id\)/.test(sql)) return [[{ person_id: 3 }]];
        if (/LEFT JOIN account_clans/.test(sql)) return [[{ clan_id: CLAN }]];
        if (/FROM accounts a JOIN people p/.test(sql)) return [[{ id: 3 }]];
        if (/FROM people p LEFT JOIN accounts a/.test(sql)) return [PEOPLE];
        if (/^SELECT \* FROM families WHERE clan_id/.test(sql)) return [families];
        if (/FROM chatbot_messages/.test(sql)) return [messages.slice().reverse()];
        return [[]];
    });
    relationshipEngine.clearClanCache(CLAN);
}
const MEMBER = { id: 9, role_id: 3, role_name: 'member', person_id: 3, clan_id: CLAN };
const MANAGER = { ...MEMBER, role_id: 2, role_name: 'manager' };

async function history(user) {
    const res = mockRes();
    await controller.history({ query: { clanId: CLAN }, user }, res);
    assert.equal(res.statusCode, 200);
    return res.body.messages;
}

test('/history: quan hệ nay chỉ quản lý thấy thì không trả tên, pathPeople; câu khác giữ nguyên', async () => {
    setup('managers');
    const rows = await history(MEMBER);
    assert.equal(rows.length, 4);
    assert.doesNotMatch(JSON.stringify(rows), /Cúc|Mơ/);
    const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
    assert.equal(byId[1].message, 'một người thân là gì của Đinh Văn Hòa?');
    assert.match(byId[2].message, /không còn hiển thị/);
    assert.equal(byId[2].metadata, null);
    assert.equal(byId[4].message, 'Trần Thị Lan là vợ của Đinh Văn Hòa.');
    assert.equal(byId[4].metadata.pathPeople.length, 2);
});

test('/history: câu chỉ nêu một người, người kia nằm trong chữ hoặc là "bạn", cũng ẩn', async () => {
    const one = (id, text) => ({ ...answer(id, text, [8]), metadata: { answer: text, personIds: [8], people: [{ id: 8, name: 'Vũ Thị Mơ' }] } });
    setup('managers', [one(1, 'Theo gia phả, vợ lẽ của Đinh Văn Hòa là: Vũ Thị Mơ.'), one(2, 'Vợ lẽ của bạn là: Vũ Thị Mơ.'), one(3, 'Vũ Thị Mơ là vợ của Đỗ Văn Tư.')]);
    const texts = Object.fromEntries((await history(MEMBER)).map((row) => [row.id, row.message]));
    assert.match(texts[1], /không còn hiển thị/);
    assert.match(texts[2], /không còn hiển thị/);
    assert.equal(texts[3], 'Vũ Thị Mơ là vợ của Đỗ Văn Tư.');
});

test('/history: quản lý và khi quan hệ còn công khai thì đọc lại đủ', async () => {
    setup('managers');
    assert.match(JSON.stringify(await history(MANAGER)), /Cúc[\s\S]*Mơ/);
    setup('public');
    assert.match(JSON.stringify(await history(MEMBER)), /Cúc[\s\S]*Mơ/);
});

test('ngữ cảnh gửi LLM và trí nhớ dựng lại từ lịch sử cũng không còn người bị ẩn', async () => {
    setup('managers');
    const context = await loadChatbotContext({ clanId: CLAN, currentMemberId: 3, conversationId: 5, user: MEMBER });
    assert.equal(context.history.length, 4);
    assert.doesNotMatch(JSON.stringify(context.history), /Cúc|Mơ/);
    assert.ok(context.history.every((row) => !('metadata' in row)));

    const scope = { clanId: CLAN, accountId: 9, currentMemberId: 3 };
    const restore = (canSeeSensitive) => relationshipEngine.runWithViewer({ canSeeSensitive }, () => restoreMemoryFromHistory(5, `s-${canSeeSensitive}`, scope));
    assert.doesNotMatch(JSON.stringify(await restore(false)), /Cúc/);
    assert.match(JSON.stringify(await restore(true)), /Cúc/);
});
