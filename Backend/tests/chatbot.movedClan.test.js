// Người đã chuyển sang họ khác không hỏi được trợ lý về họ cũ, kể cả khi liên kết account_clans cũ còn active.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.GROQ_API_KEY = '';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const { canAccessClan } = require('../src/modules/chatbot/chatbotContext');

const user = (id, roleId = 3) => ({ id, role_id: roleId });
const allowed = (account, clanId) => canAccessClan({ user: account }, clanId);

test('hồ sơ chính đã sang họ 3, liên kết cũ ở họ 7 còn active: chỉ vào được họ 3', async () => {
    const state = seedTwoClans(createSqliteDb());
    assert.equal(await allowed(user(70), 7), true);
    state.sqlite.exec('UPDATE people SET clan_id = 3 WHERE id = 170');
    assert.equal(await allowed(user(70), 7), false);
    assert.equal(await allowed(user(70), 3), true);
});

test('quản lý chuyển họ cũng mất quyền ở họ cũ; admin vào mọi họ', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec('UPDATE people SET clan_id = 3 WHERE id = 177');
    assert.equal(await allowed(user(77, 2), 7), false);
    assert.equal(await allowed(user(999, 1), 7), true);
});

test('tài khoản chưa gắn hồ sơ chính dùng liên kết đang hoạt động; liên kết chờ duyệt, tài khoản lạ thì không', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec('UPDATE accounts SET person_id = NULL WHERE id IN (12, 13)');
    state.sqlite.exec("UPDATE account_clans SET status = 'pending' WHERE account_id = 13");
    assert.equal(await allowed(user(12), 3), true);
    assert.equal(await allowed(user(12), 7), false);
    assert.equal(await allowed(user(13), 3), false);
    assert.equal(await allowed(user(555), 3), false);
    assert.equal(await allowed(undefined, 3), false);
});
