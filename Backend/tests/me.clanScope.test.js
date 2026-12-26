// /api/me: dòng họ của tài khoản lấy từ hồ sơ chính và liên kết đang hoạt động, không từ "góc nhìn" đã lưu trước khi chuyển họ.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const me = require('../src/modules/me/me.controller');
const { registerClanWithManager } = require('../src/modules/clan/clan.controller');

// Tài khoản 12 ở họ 3 nhưng góc nhìn mặc định còn trỏ tới người 170 của họ 7.
function staleDefault() {
    const state = seedTwoClans(createSqliteDb());
    state.insert('account_people', { account_id: 12, person_id: 170, clan_id: 7, is_default: 1 });
    return state;
}

test('góc nhìn mặc định còn trỏ sang họ cũ: chỉ trả người và ngữ cảnh của họ hiện tại', async () => {
    const state = staleDefault();
    const people = (await call(state, me.listContextPeople, 12)).body;
    assert.equal(people.clanId, 3);
    assert.deepEqual(people.people.map((row) => row.id).sort(), [112, 113, 120]);
    const context = (await call(state, me.getMyContext, 12)).body;
    assert.deepEqual([context.clanId, context.clanName, context.currentMemberId], [3, 'Họ Ba', 112]);
});

test('không chọn được người của họ cũ, chọn người họ hiện tại thì được', async () => {
    const state = staleDefault();
    state.insert('people', { id: 171, clan_id: 7, display_name: 'Bảy Mốt' }, { id: 114, clan_id: 3, display_name: 'Mười Bốn' });
    assert.equal((await call(state, me.setCurrentPerson, 12, { body: { personId: 171, clanId: 7 } })).statusCode, 403);
    assert.equal((await call(state, me.setCurrentPerson, 12, { body: { personId: 114 } })).statusCode, 200);
    assert.equal((await call(state, me.getMyContext, 12)).body.currentMemberId, 114, 'góc nhìn trong họ vẫn dùng được');
});

test('tài khoản không còn thuộc họ nào không dùng được góc nhìn cũ; admin thì vẫn dùng', async () => {
    const state = staleDefault();
    state.sqlite.exec('UPDATE accounts SET person_id = NULL WHERE id = 12; DELETE FROM account_clans WHERE account_id = 12');
    assert.equal((await call(state, me.listContextPeople, 12)).body.code, 'CLAN_CONTEXT_REQUIRED');
    state.sqlite.exec('UPDATE accounts SET role_id = 1 WHERE id = 12');
    assert.equal((await call(state, me.listContextPeople, 12)).body.clanId, 7);
});
