// Chuyển người sang dòng họ khác từ form cây, màn nội dung admin hoặc màn quản lý: liên kết tài khoản - dòng họ đi theo.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const tree = require('../src/modules/genealogy/tree.controller');
const admin = require('../src/modules/admin/admin.controller');
const manager = require('../src/modules/manager/member.controller');

const ADMIN = 1;
function setup() {
    const state = seedTwoClans(createSqliteDb());
    state.insert('accounts', { id: ADMIN, email: 'admin@example.test', role_id: 1 });
    state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' }, { clan_id: 7, plan_id: 1, status: 'active' });
    return state;
}
const links = (state) => state.all('SELECT clan_id, person_id FROM account_clans WHERE account_id = 12 ORDER BY id');

const MOVES = [
    ['form cây', tree.updateTreePerson, '112'],
    ['màn nội dung admin', admin.updateMember, '112'],
    ['màn quản lý thành viên', manager.updateMemberByManager, '12'],
];
for (const [name, handler, id] of MOVES) {
    test(`${name}: liên kết chuyển sang dòng họ mới`, async () => {
        const state = setup();
        // Tài khoản từng có liên kết ở họ mới qua một hồ sơ khác: không được làm lệnh chuyển lỗi vì trùng khóa.
        state.insert('people', { id: 200, clan_id: 7, display_name: 'Hồ sơ khác' });
        state.insert('account_clans', { account_id: 12, clan_id: 7, person_id: 200, status: 'active' });
        const res = await call(state, handler, ADMIN, { params: { id }, body: { clan_id: 7 } });
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        assert.deepEqual(links(state), [{ clan_id: 7, person_id: 112 }]);
    });

    test(`${name}: sửa mà không đổi dòng họ thì giữ liên kết`, async () => {
        const state = setup();
        const res = await call(state, handler, ADMIN, { params: { id }, body: { hometown: 'Huế' } });
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        assert.deepEqual(links(state), [{ clan_id: 3, person_id: 112 }]);
    });
}

test('màn nội dung admin gỡ người khỏi dòng họ: bỏ liên kết', async () => {
    const state = setup();
    const res = await call(state, admin.updateMember, ADMIN, { params: { id: '112' }, body: { clan_id: null } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(links(state), []);
});
