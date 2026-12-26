// Tiêu đề hội thoại (conversations.title) lấy từ câu hỏi đầu nên có thể chứa tên người nay đã ẩn. Chưa API nào trả tiêu đề ra;
// test này khóa lại: ai làm danh sách hội thoại phải lọc tiêu đề theo quyền hiện tại trước (hiddenRelations.js) rồi mới sửa test.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.GROQ_API_KEY = '';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const controller = require('../src/modules/chatbot/chatbotController');
const memberChat = require('../src/modules/member/memberChat.controller');

const SRC = path.join(__dirname, '..', 'src');
const sourceFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => (entry.isDirectory() ? sourceFiles(path.join(dir, entry.name)) : entry.name.endsWith('.js') ? [path.join(dir, entry.name)] : []));

test('chỉ nơi tự đặt tiêu đề mới đọc cột title của conversations', () => {
    const readers = [];
    for (const file of sourceFiles(SRC)) {
        const text = fs.readFileSync(file, 'utf8');
        for (const { index } of text.matchAll(/FROM\s+conversations\b/gi)) {
            const columns = text.slice(Math.max(0, index - 300), index).split(/SELECT/i).pop();
            if (/\btitle\b|\*/.test(columns)) readers.push(path.relative(SRC, file).replaceAll('\\', '/'));
        }
        assert.doesNotMatch(text, /JOIN\s+conversations\b/i, `${file} nối bảng conversations: kiểm xem có trả tiêu đề không`);
    }
    assert.deepEqual(readers, ['modules/chatbot/chatbotHistoryStore.js']);
});

test('hỏi, đọc lịch sử, đọc tin nhắn không trả tiêu đề thô', async () => {
    const TITLE = 'Lê Thị Cúc là vợ lẽ của ai';
    createMockDb(async (sql) => {
        if (/FROM conversations/.test(sql)) return [[{ id: 5, account_id: 9, title: TITLE }]];
        if (/INFORMATION_SCHEMA\.TABLES/.test(sql)) return [[{ 1: 1 }]];
        if (/INFORMATION_SCHEMA\.COLUMNS/.test(sql)) return [['id', 'conversation_id', 'clan_id', 'account_id', 'role', 'message', 'metadata'].map((name) => ({ COLUMN_NAME: name }))];
        if (/LEFT JOIN account_clans/.test(sql)) return [[{ clan_id: 51 }]];
        if (/FROM accounts a JOIN people p/.test(sql)) return [[{ id: 3 }]];
        return [[]];
    });
    const user = { id: 9, role_id: 3, role_name: 'member', person_id: 3, clan_id: 51 };
    const call = async (handler, req) => {
        const res = mockRes();
        await handler({ user, query: {}, params: {}, body: {}, app: { locals: {} }, ...req }, res);
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        assert.doesNotMatch(JSON.stringify(res.body), /Cúc/);
    };
    await call(controller.history, { query: { clanId: 51 } });
    await call(controller.ask, { body: { message: 'Bạn làm được những gì?', clanId: 51, conversationId: 5 } });
    await call(memberChat.getChatMessages, {});
});
