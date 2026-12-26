// Một lượt /ask không chạy lại cùng một câu SQL với cùng tham số (danh sách liên hệ của cả họ từng đọc 3–4 lần mỗi câu).
process.env.GROQ_API_KEY = '';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e-check');
const db = require('../src/config/db');

const COLUMNS = ['id', 'conversation_id', 'clan_id', 'account_id', 'current_member_id', 'role', 'message', 'intent', 'confidence', 'metadata', 'created_at'];
const baseQuery = db.query;
let log = [];
let stored = [];

// Như máy thật: có bảng hội thoại, tin nhắn và một tin cũ trong lịch sử.
db.query = async (sql, params = []) => {
    const text = String(sql).replace(/\s+/g, ' ').trim();
    log.push(`${text} ${JSON.stringify(params)}`);
    if (/INFORMATION_SCHEMA\.TABLES/.test(text)) return [[{ 1: 1 }]];
    if (/INFORMATION_SCHEMA\.COLUMNS/.test(text)) return [COLUMNS.map((name) => ({ COLUMN_NAME: name }))];
    if (/^SELECT id FROM conversations/.test(text)) return [[{ id: 5 }]];
    if (/^SELECT title FROM conversations/.test(text)) return [[{ title: 'Đã đặt' }]];
    if (/^INSERT INTO chatbot_messages/.test(text)) { stored.push(params); return [{ insertId: stored.length }]; }
    if (/ FROM chatbot_messages /.test(text)) return [[{ sender: 'bot', message: 'Chào bạn', intent: 'general_chat', metadata: '{}' }]];
    return baseQuery(sql, params);
};

test('cùng SQL cùng tham số chỉ chạy một lần trong một lượt hỏi', async () => {
    for (const [index, question] of ['Bố tôi là ai?', 'Đinh Văn Nam là gì của tôi?', 'Đinh Văn Lâm sinh năm nào?', 'Có ai tên Hùng không?'].entries()) {
        log = [];
        stored = [];
        const { body } = await ask(question, `query-count-${index}`);
        assert.equal(body.success, true);
        assert.equal(stored.length, 2, 'vẫn lưu câu hỏi và câu trả lời');
        assert.deepEqual(log.filter((item, at) => log.indexOf(item) !== at), [], question);
    }
});

test('liên hệ đọc lại ở lượt sau, không giữ qua yêu cầu khác', async () => {
    const contactReads = () => log.filter((item) => item.startsWith('SELECT id, phone, email, address FROM people')).length;
    log = [];
    await ask('Bố tôi là ai?', 'query-count-again-1');
    await ask('Bố tôi là ai?', 'query-count-again-2');
    assert.equal(contactReads(), 2);
});
