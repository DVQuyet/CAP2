// /api/me: dòng họ của tài khoản lấy từ hồ sơ chính và liên kết đang hoạt động, không từ "góc nhìn" đã lưu trước khi chuyển họ.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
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

test('gửi thẳng id của người bị ẩn hoặc đã lưu trữ: thành viên nhận 404, không biết tên; quản lý chọn được người bị ẩn', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.insert('people', { id: 115, clan_id: 3, display_name: 'Người Ẩn' }, { id: 116, clan_id: 3, display_name: 'Người Lưu Trữ' });
    state.insert('families', { id: 1, clan_id: 3, father_id: 113, mother_id: 115, visibility: 'managers' });
    state.insert('archived_members', { person_json: '{"id":116}' });
    for (const personId of [115, 116]) {
        const res = await call(state, me.setCurrentPerson, 12, { body: { personId } });
        assert.equal(res.statusCode, 404, JSON.stringify(res.body));
        assert.doesNotMatch(JSON.stringify(res.body), /Người (Ẩn|Lưu)/);
    }
    assert.deepEqual(state.all('SELECT * FROM account_people'), []);
    assert.equal((await call(state, me.setCurrentPerson, 20, { body: { personId: 115 } })).statusCode, 200);
});

test('người đã chọn sau đó bị ẩn hoặc lưu trữ: ngữ cảnh quay về hồ sơ chính, không còn tên; quản lý vẫn thấy người bị ẩn', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.insert('people', { id: 115, clan_id: 3, display_name: 'Người Ẩn' }, { id: 116, clan_id: 3, display_name: 'Người Lưu Trữ' }, { id: 117, clan_id: 3, display_name: 'Ẩn Hai' });
    for (const [accountId, personId] of [[12, 115], [13, 116], [20, 117]]) {
        assert.equal((await call(state, me.setCurrentPerson, accountId, { body: { personId } })).statusCode, 200);
        assert.equal((await call(state, me.getMyContext, accountId)).body.currentMemberId, personId);
    }
    state.insert('families', { id: 1, clan_id: 3, father_id: 113, mother_id: 115, visibility: 'managers' },
        { id: 2, clan_id: 3, father_id: 112, mother_id: 117, visibility: 'managers' });
    state.insert('archived_members', { person_json: '{"id":116}' });
    for (const [accountId, ownId] of [[12, 112], [13, 113]]) {
        const { body } = await call(state, me.getMyContext, accountId);
        assert.equal(body.currentMemberId, ownId);
        assert.doesNotMatch(JSON.stringify(body), /Người (Ẩn|Lưu)/);
    }
    assert.equal((await call(state, me.getMyContext, 20)).body.currentMemberId, 117);
});

test('chọn hồ sơ: đặt READ COMMITTED trước khi mở transaction, để sau khi chờ khóa thấy người vừa nhận hồ sơ', async () => {
    const mock = createMockDb(() => [[]]);
    await me.setCurrentPerson({ user: { id: 12, role_id: 3 }, body: { personId: 114 } }, mockRes());
    const steps = mock.calls.map((row) => row.sql);
    const begin = steps.indexOf('BEGIN');
    assert.ok(begin > 0);
    assert.match(steps[begin - 1], /^SET TRANSACTION ISOLATION LEVEL READ COMMITTED/);
    assert.ok(!steps.slice(begin).some((sql) => /^(CREATE|ALTER)/.test(sql)), 'DDL trong transaction làm MySQL tự commit, mất khóa');
});

const REGISTER = { clan_name: 'Họ Mới', email: 'moi@example.test', password: 'Mat-khau-dai-2026!', display_name: 'Nguyễn Văn Mới' };
const linksOf = (state) => state.all('SELECT account_id, clan_id, person_id, status FROM account_clans WHERE clan_id NOT IN (3, 7)');

test('đăng ký dòng họ kèm quản lý: có liên kết tài khoản - dòng họ, sửa hồ sơ ngay được và không sinh liên kết trùng', async () => {
    const state = seedTwoClans(createSqliteDb());
    const { body } = await call(state, registerClanWithManager, null, { body: REGISTER });
    assert.equal(body.success, true, JSON.stringify(body));
    const link = { account_id: body.account_id, clan_id: body.clan_id, person_id: body.person_id, status: 'active' };
    assert.deepEqual(linksOf(state), [link]);

    const res = await call(state, me.updateMyProfile, body.account_id, { body: { phone: '0900000000' } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.profile.clan_id, body.clan_id);
    assert.deepEqual(linksOf(state), [link]);
});

test('đăng ký dòng họ: ghi liên kết lỗi thì không để lại dòng họ, hồ sơ, tài khoản', async (t) => {
    t.mock.method(console, 'error', () => {});
    const state = seedTwoClans(createSqliteDb());
    state.fail = /INTO account_clans/;
    const res = await call(state, registerClanWithManager, null, { body: REGISTER });
    assert.equal(res.statusCode, 500);
    assert.equal(state.all('SELECT id FROM clans').length, 2);
    assert.deepEqual(state.all("SELECT id FROM accounts WHERE email = 'moi@example.test'"), []);
});

test('quản lý đăng ký trước khi có bản sửa (thiếu liên kết) vẫn sửa được hồ sơ và được bù liên kết', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec('DELETE FROM account_clans WHERE account_id = 20');
    const res = await call(state, me.updateMyProfile, 20, { body: { phone: '0900000000' } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(state.all('SELECT clan_id, person_id, status FROM account_clans WHERE account_id = 20'), [{ clan_id: 3, person_id: 120, status: 'active' }]);
});

test('liên kết cũ lệch với hồ sơ chính: sửa hồ sơ giữ đúng họ của hồ sơ chính', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec('UPDATE people SET clan_id = 3 WHERE id = 170');
    const res = await call(state, me.updateMyProfile, 70, { body: { phone: '0900000000' } });
    assert.equal(res.body.profile.clan_id, 3);
    assert.deepEqual(state.all('SELECT clan_id FROM account_clans WHERE account_id = 70'), [{ clan_id: 3 }]);
});
