// Hồ sơ của thành viên phải khớp với cây: quan hệ visibility = 'managers' bị ẩn ở cả hai nơi.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { getProfile } = require('../src/modules/member/memberProfile.controller');
const { getOwnedFamilyRelations } = require('../src/modules/member/memberAccount.helpers');

// 112 có quan hệ ẩn với 113 (con 201). 113 còn một quan hệ công khai với 120 khi withPublic = true.
function setup({ withPublic = false } = {}) {
    const state = seedTwoClans(createSqliteDb());
    state.insert('families', { id: 1, clan_id: 3, father_id: 112, mother_id: 113, visibility: 'managers' });
    state.insert('children', { family_id: 1, person_id: 201 });
    if (withPublic) state.insert('families', { id: 2, clan_id: 3, father_id: 120, mother_id: 113, visibility: 'public' });
    return state;
}
const pick = ({ family_id, spouse_id, children_ids }) => ({ family_id, spouse_id, children_ids });
const profileOf = async (state, accountId) => pick((await call(state, getProfile, accountId)).body.profile);

test('thành viên: hồ sơ không trả vợ/chồng của quan hệ bị ẩn, vẫn thấy con như trên cây', async () => {
    assert.deepEqual(await profileOf(setup(), 12), { family_id: 1, spouse_id: null, children_ids: [201] });
    assert.deepEqual(await profileOf(setup(), 13), { family_id: null, spouse_id: null, children_ids: [] });
});

test('bên bị giấu chọn theo số quan hệ của cả hai người, đúng như cây', async () => {
    const state = setup({ withPublic: true });
    // 113 có hai quan hệ nên cây giữ 113 và giấu 112.
    assert.deepEqual(await profileOf(state, 12), { family_id: null, spouse_id: null, children_ids: [] });
    assert.deepEqual(await profileOf(state, 13), { family_id: 1, spouse_id: null, children_ids: [201] });
});

test('quản lý xem hồ sơ của mình vẫn đủ quan hệ; quan hệ công khai không đổi', async () => {
    const state = setup();
    assert.deepEqual(await getOwnedFamilyRelations(112, { role_id: 2 }), { family_id: 1, spouse_id: 113, children_ids: [201] });
    state.sqlite.exec("UPDATE families SET visibility = 'public'");
    assert.deepEqual(await profileOf(state, 12), { family_id: 1, spouse_id: 113, children_ids: [201] });
    assert.deepEqual(await profileOf(state, 20), { family_id: null, spouse_id: null, children_ids: [] });
});
