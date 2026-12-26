const test = require('node:test');
const assert = require('node:assert/strict');
const { buildKinshipGraph, MALE, FEMALE } = require('../src/modules/genealogy/core/kinshipGraph');
const {
    describeConsanguine, describeKinship, normalizeRegion, parentSiblingTerm, parentSiblingSpouseTerm,
} = require('../src/modules/genealogy/core/kinshipNaming');

test('vai anh chị họ theo nhánh cha mẹ kể cả khi con nhánh trên sinh sau', () => {
    const graph = buildKinshipGraph({
        people: [
            { id: 1 }, { id: 2, gender: MALE }, { id: 3, gender: FEMALE },
            { id: 4, gender: FEMALE, birth_date: '2026-02-16' },
            { id: 5, gender: MALE, birth_date: '2025-07-04' },
        ],
        families: [{ id: 10, father_id: 1 }, { id: 11, father_id: 2 }, { id: 12, mother_id: 3 }],
        children: [
            { family_id: 10, person_id: 2, sort_order: 1 },
            { family_id: 10, person_id: 3, sort_order: 2 },
            { family_id: 11, person_id: 4 }, { family_id: 12, person_id: 5 },
        ],
    });
    const older = describeConsanguine(graph, 5, 4, 'north');
    assert.equal(older.label, 'chị họ');
    assert.deepEqual([older.side, older.branchSourceId, older.branchTargetId], ['maternal', 3, 2]);
    const younger = describeKinship(graph, 4, 5);
    assert.equal(younger.label, 'em họ');
    assert.equal(younger.side, 'paternal');
});

test('chưa biết vai thì giữ các khả năng, từ gọi bên nội và ngoại theo vùng', () => {
    const aunt = { gender: FEMALE };
    const uncle = { gender: MALE };
    assert.equal(normalizeRegion(''), 'north');
    assert.equal(parentSiblingTerm(aunt, MALE, null, 'north'), 'bác/cô');
    assert.equal(parentSiblingTerm(aunt, MALE, null, 'central'), 'o');
    assert.equal(parentSiblingTerm(uncle, FEMALE, null, 'north'), 'bác/cậu');
    assert.equal(parentSiblingTerm(uncle, FEMALE, 'senior', 'south'), 'cậu');
    assert.equal(parentSiblingSpouseTerm('cậu', uncle, 'central'), 'mự');
    assert.equal(parentSiblingSpouseTerm('cậu', uncle, 'south'), 'mợ');
});

test('vợ của cậu được xác định qua đúng người trung gian và vùng xưng hô', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1 }, { id: 2, gender: FEMALE }, { id: 3, gender: MALE }, { id: 4 }, { id: 5, gender: FEMALE }],
        families: [{ id: 10, father_id: 1 }, { id: 11, mother_id: 2 }, { id: 12, father_id: 3, mother_id: 5 }],
        children: [{ family_id: 10, person_id: 2 }, { family_id: 10, person_id: 3 }, { family_id: 11, person_id: 4 }],
    });
    const relation = describeKinship(graph, 4, 5, { region: 'central' });
    assert.deepEqual([relation.label, relation.viaPersonId, relation.relativeGeneration], ['mự', 3, -1]);
    assert.equal(describeConsanguine(graph, 4, 5, 'central'), null);
});

test('con thừa tự và cha nuôi không bị gọi như quan hệ ruột, người lạ không có nhãn', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1, gender: MALE }, { id: 2 }, { id: 3 }],
        families: [{ id: 10, father_id: 1 }],
        children: [{ family_id: 10, person_id: 2, child_type: 'heir' }],
    });
    assert.equal(describeKinship(graph, 1, 2).label, 'con thừa tự');
    assert.equal(describeKinship(graph, 2, 1).label, 'cha nuôi');
    assert.equal(describeKinship(graph, 2, 3), null);
    assert.equal(describeKinship(graph, 2, 99), null);
});
