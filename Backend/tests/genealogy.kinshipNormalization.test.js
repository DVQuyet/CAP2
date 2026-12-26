const test = require('node:test');
const assert = require('node:assert/strict');
const {
    normalizeGender, normalizeChildType, normalizeUnionType, normalizeRelationshipStatus,
    isBloodLink, isAdoptiveLink, buildKinshipGraph,
} = require('../src/modules/genealogy/core/kinshipGraph');
const { normalizePrecision } = require('../src/modules/genealogy/core/dates');

test('dữ liệu chuỗi từ bản nhập giữ loại quan hệ và độ chính xác sau khi chuẩn hóa', () => {
    assert.equal(normalizeGender('2'), 2);
    assert.equal(normalizeGender(''), null);
    assert.equal(normalizeGender(3), null);
    assert.equal(normalizeChildType(' HEIR '), 'heir');
    assert.equal(normalizeUnionType(' Concubine '), 'concubine');
    assert.equal(normalizeRelationshipStatus(' DIVORCED '), 'divorced');
    assert.equal(normalizePrecision(' Approximate '), 'approximate');
});

test('phân biệt giá trị unknown đã khai báo và trường bị bỏ trống', () => {
    assert.equal(normalizePrecision('unknown'), 'unknown');
    assert.equal(normalizePrecision(undefined), 'exact');
    assert.equal(normalizeUnionType('unknown'), 'unknown');
    assert.equal(normalizeUnionType(null), 'marriage');
    assert.equal(normalizeRelationshipStatus('unknown'), 'unknown');
    assert.equal(normalizeRelationshipStatus(''), 'active');
});

test('nhóm huyết thống, nuôi và liên kết khác không lẫn nhau khi truy ngược cha mẹ', () => {
    const types = ['biological', 'unknown', 'adopted', 'heir', 'step', 'foster'];
    const graph = buildKinshipGraph({
        people: [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id })),
        families: [{ id: 10, father_id: 1 }],
        children: types.map((type, index) => ({ person_id: index + 2, family_id: 10, child_type: type })),
    });
    const links = graph.childLinksOfFamily(10);
    assert.deepEqual(links.filter(isBloodLink).map((link) => link.childType), ['biological', 'unknown']);
    assert.deepEqual(links.filter(isAdoptiveLink).map((link) => link.childType), ['adopted', 'heir']);
    assert.deepEqual(graph.childIds(1, 'kin'), [2, 3, 4, 5]);
    assert.deepEqual(graph.parentIds(6, 'kin'), []);
    assert.deepEqual(graph.parentIds(6, 'any'), [1]);
});
