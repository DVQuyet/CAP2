process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

// Q-2: /ask đầy đủ, thành viên gửi currentMemberId của người khác thì tin lưu vẫn mang hồ sơ của chính họ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const controller = require('../src/modules/chatbot/chatbotController');

const OWN_ID = 5;
const OTHER_ID = 7;
const COLUMNS = ['id', 'clan_id', 'account_id', 'current_member_id', 'role', 'message', 'intent', 'metadata'];
const target = { id: OTHER_ID, clan_id: 13, display_name: 'Đinh Văn Bình', phone: '+9990007', email: 'q2@example.test', address: 'Số 7 đường Mẫu' };
const member = { id: 9, role_id: 3, role_name: 'member', person_id: OWN_ID };

test('/ask bỏ qua currentMemberId của người khác, tin lưu dùng hồ sơ của chính tài khoản', async () => {
    const mock = createMockDb(async (sql, params) => {
        if (/INFORMATION_SCHEMA\.TABLES/.test(sql)) return [params[0] === 'chatbot_messages' ? [{ 1: 1 }] : []];
        if (/INFORMATION_SCHEMA\.COLUMNS/.test(sql)) return [COLUMNS.map((name) => ({ COLUMN_NAME: name }))];
        if (/^SELECT COALESCE\(p.id, ac.person_id\)/.test(sql)) return [[{ person_id: OWN_ID }]];
        if (/^SELECT p.id FROM accounts a JOIN people p/.test(sql)) return [[{ id: OWN_ID }]];
        if (/LEFT JOIN account_clans/.test(sql)) return [[{ clan_id: 13 }]];
        if (/FROM people p LEFT JOIN accounts a|FROM people p WHERE p.clan_id|FROM people WHERE clan_id = \? AND id IN/.test(sql)) return [[target]];
        if (/^INSERT INTO chatbot_messages/.test(sql)) return [{ insertId: 43 }];
    });
    const res = mockRes();
    await controller.ask({
        body: { message: 'Đinh Văn Bình sinh năm nào?', clanId: 13, currentMemberId: OTHER_ID },
        user: member,
    }, res);
    assert.equal(res.statusCode, 200);

    const inserts = mock.find(/^INSERT INTO chatbot_messages/);
    assert.ok(inserts.length > 0);
    for (const { sql, params } of inserts) {
        const columns = /\(([^)]+)\)/.exec(sql)[1].split(', ');
        const stored = params[columns.indexOf('current_member_id')];
        assert.notEqual(Number(stored), OTHER_ID);
        assert.equal(Number(stored), OWN_ID);
    }
});
