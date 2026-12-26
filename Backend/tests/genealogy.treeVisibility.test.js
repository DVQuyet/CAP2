// Thành viên thường không được nhận dấu vết của quan hệ bị ẩn (families.visibility = 'managers') qua các trường của gia đình.
const test = require('node:test');
const assert = require('node:assert/strict');
const { applyFamilyVisibility } = require('../src/modules/genealogy/treeVisibility');

const open = { id: 1, clan_id: 3, father_id: 10, mother_id: 11, union_type: 'marriage', wife_rank: 1, husband_rank: null, relationship_status: 'divorced', visibility: 'public' };
const secret = {
    id: 2, clan_id: 3, father_id: 10, mother_id: 12, union_type: 'concubine', wife_rank: 2, husband_rank: 1,
    relationship_status: 'separated', ended_at: '1970-01-01', ended_at_precision: 'year', marriage_date: '1960-01-01',
    marriage_date_precision: 'year', relation_note: 'ghi chú', source_type: 'oral', source_note: 'nguồn', visibility: 'managers',
};
const tree = {
    people: [10, 11, 12, 13].map((id) => ({ id })), families: [open, secret], children: [{ family_id: 2, person_id: 13 }],
};

test('gia đình bị ẩn trông như gia đình một cha bình thường, không lộ loại quan hệ, thứ bậc, tình trạng', () => {
    const scoped = applyFamilyVisibility(tree, { role_id: 3 });
    assert.deepEqual(scoped.families[1], {
        id: 2, clan_id: 3, father_id: 10, mother_id: null, union_type: 'marriage', wife_rank: null, husband_rank: null,
        relationship_status: 'active', ended_at: null, ended_at_precision: 'exact', marriage_date: null,
        marriage_date_precision: 'exact', relation_note: null, source_type: null, source_note: null, visibility: 'public',
    });
    assert.deepEqual(scoped.families[0], open, 'gia đình công khai giữ nguyên');
    assert.deepEqual(scoped.people.map((person) => person.id), [10, 11, 13]);
    assert.deepEqual(scoped.children, tree.children);
});

test('quản lý vẫn thấy đủ', () => {
    assert.deepEqual(applyFamilyVisibility(tree, { role_id: 2 }).families[1], secret);
});
