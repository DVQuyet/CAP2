process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const controller = require('../src/modules/chatbot/chatbotController');
const { saveFeedback } = require('../src/modules/chatbot/chatbotFeedbackService');
const { hideHistoryRows } = require('../src/modules/chatbot/chatbotHistoryStore');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');
const DDL = /^(CREATE|ALTER|SHOW COLUMNS)\b/i;
const dbError = (code) => Object.assign(new Error(`lỗi DB ${code} ở bảng bí mật`), { code });

test('đánh giá và lịch sử trợ lý không còn tự tạo bảng, thêm cột lúc chạy', () => {
    for (const name of ['chatbotFeedbackService.js', 'chatbotHistoryStore.js']) {
        const source = read('src', 'modules', 'chatbot', name);
        assert.doesNotMatch(source, /CREATE TABLE|ALTER TABLE|ensureChatbot/, name);
    }
});

test('bảng chatbot_feedback và cột hidden_at có nơi tạo ngoài mã chạy', () => {
    const schema = read('..', 'database', 'schema', '02_modules.sql');
    assert.match(schema, /CREATE TABLE IF NOT EXISTS `chatbot_feedback`/);
    assert.match(schema, /`hidden_at` timestamp NULL DEFAULT NULL/);
    const { BASELINE } = require('../scripts/sqlFiles');
    const name = '2026_12_26_bo_sung_cot_va_chi_muc.sql';
    assert.ok(name > BASELINE);
    assert.ok(read('..', 'database', 'migrations', name).includes('ALTER TABLE chatbot_messages ADD COLUMN hidden_at TIMESTAMP NULL DEFAULT NULL'));
});

test('lưu đánh giá không gửi câu CREATE/ALTER nào', async () => {
    const mock = createMockDb((sql) => {
        if (/^SELECT \* FROM chatbot_messages WHERE id = \?/.test(sql)) return [[{ id: 11, account_id: 9, clan_id: 13, role: 'assistant' }]];
        if (/^INSERT INTO chatbot_feedback/.test(sql)) return [{ affectedRows: 1 }];
        return [[]];
    });
    const result = await saveFeedback({ messageId: 11, accountId: 9, body: { rating: 1 } });
    assert.equal(result.status, 200);
    assert.equal(mock.find(/^INSERT INTO chatbot_feedback/).length, 1);
    assert.deepEqual(mock.find(DDL).map((call) => call.sql), []);
});

test('DB chưa có bảng đánh giá: trả câu lỗi chung, không lộ lỗi DB', async (t) => {
    t.mock.method(console, 'error', () => {});
    createMockDb((sql) => {
        if (/^SELECT \* FROM chatbot_messages WHERE id = \?/.test(sql)) return [[{ id: 11, account_id: 9, clan_id: 13, role: 'assistant' }]];
        if (/^INSERT INTO chatbot_feedback/.test(sql)) throw dbError('ER_NO_SUCH_TABLE');
        if (/LEFT JOIN account_clans/.test(sql)) return [[{ clan_id: 13 }]];
        return [[]];
    });
    const res = mockRes();
    await controller.feedback({ params: { id: 11 }, body: { rating: 1 }, user: { id: 9, role_name: 'member' } }, res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.success, false);
    assert.doesNotMatch(JSON.stringify(res.body), /ER_NO_SUCH_TABLE|bảng bí mật/);
});

test('bảng tin nhắn thiếu cột hidden_at: xóa lịch sử báo chưa làm được, không tự ALTER và không UPDATE', async () => {
    const mock = createMockDb((sql) => {
        if (/INFORMATION_SCHEMA\.TABLES/i.test(sql)) return [[{ TABLE_NAME: 'chatbot_messages', ok: 1 }]];
        if (/INFORMATION_SCHEMA\.COLUMNS/i.test(sql) || /^SHOW COLUMNS/i.test(sql)) {
            return [['id', 'account_id', 'clan_id'].map((name) => ({ COLUMN_NAME: name, Field: name }))];
        }
        return [[]];
    });
    assert.equal(await hideHistoryRows(9, 13), null);
    assert.deepEqual(mock.find(/^(CREATE|ALTER|UPDATE)\b/i).map((call) => call.sql), []);
});
