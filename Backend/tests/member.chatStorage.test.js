// Hội thoại thành viên: câu hỏi và câu trả lời lưu cùng nhau, lưu không được thì báo lỗi.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { sendChatMessage, getChatMessages } = require('../src/modules/member/memberChat.controller');

const setup = () => seedTwoClans(createSqliteDb());

test('gửi tin nhắn: lưu đủ hai dòng, lần sau dùng lại hội thoại cũ', async () => {
    const state = setup();
    for (const message of ['Chào', 'Hỏi tiếp']) {
        assert.equal((await call(state, sendChatMessage, 12, { body: { message } })).body.success, true);
    }
    const res = await call(state, getChatMessages, 12);
    assert.deepEqual(res.body.messages.map((row) => row.sender_type), ['user', 'ai', 'user', 'ai']);
    assert.equal(state.all('SELECT id FROM conversations').length, 1);
});

test('tài khoản chưa có dòng họ vẫn nhận câu hướng dẫn và được lưu', async () => {
    const state = setup();
    state.sqlite.exec('UPDATE people SET clan_id = NULL WHERE id = 112; DELETE FROM account_clans WHERE account_id = 12');
    const res = await call(state, sendChatMessage, 12, { body: { message: 'Chào' } });
    assert.equal(res.body.intent, 'NO_CLAN');
    assert.equal(state.all('SELECT id FROM messages').length, 2);
});

for (const [name, pattern] of [['cả hai lần ghi', /INTO messages/], ['lần ghi câu trả lời', null]]) {
    test(`${name} bị lỗi: trả 500, không báo thành công và không để lại nửa hội thoại`, async (t) => {
        t.mock.method(console, 'error', () => {});
        const state = setup();
        let writes = 0;
        state.fail = pattern || { test: (sql) => /INTO messages/.test(sql) && ++writes === 2 };
        const res = await call(state, sendChatMessage, 12, { body: { message: 'Chào' } });
        assert.equal(res.statusCode, 500);
        assert.equal(res.body.success, false);
        assert.deepEqual(state.all('SELECT id FROM messages'), []);
    });
}
