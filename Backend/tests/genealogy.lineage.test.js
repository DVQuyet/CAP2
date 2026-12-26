const test = require('node:test');
const assert = require('node:assert/strict');
const { buildKinshipGraph } = require('../src/modules/genealogy/core/kinshipGraph');
const {
    DEFAULT_POLICY, normalizePolicy, lineageLinkOf, lineageParentOf, computeLineage, computeGenerations, generationChanges,
} = require('../src/modules/genealogy/core/lineage');

test('chính sách thiếu dùng mặc định, chặn giá trị ngoài khoảng và giữ ngưỡng cảnh báo bằng 0', () => {
    assert.deepEqual(normalizePolicy(null), DEFAULT_POLICY);
    const policy = normalizePolicy({ sameAncestorWarnGenerations: 0, minParentAge: -1, maxFatherAge: 999, region: '?' });
    assert.equal(policy.sameAncestorWarnGenerations, 0);
    assert.equal(policy.minParentAge, 8);
    assert.equal(policy.maxFatherAge, 110);
    assert.equal(policy.region, DEFAULT_POLICY.region);
});

test('đổi dòng cha sang dòng mẹ đổi người nối dòng và đời gốc, dâu rể cùng đời với người trong họ', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1, gender: 1, generation: 2 }, { id: 2, gender: 2, generation: 4 }, { id: 3 }],
        families: [{ id: 10, father_id: 1, mother_id: 2 }],
        children: [{ family_id: 10, person_id: 3 }],
    });
    const maternal = normalizePolicy({ lineage: 'matrilineal' });
    assert.equal(lineageParentOf(graph, 3), 1);
    assert.equal(lineageParentOf(graph, 3, maternal), 2);
    assert.equal(computeLineage(graph, maternal).get(1).role, 'in_law');
    const paternalRows = computeGenerations(graph);
    const maternalRows = computeGenerations(graph, maternal);
    assert.deepEqual([1, 2, 3].map((id) => paternalRows.get(id)), [2, 2, 3]);
    assert.deepEqual([1, 2, 3].map((id) => maternalRows.get(id)), [4, 4, 5]);
    assert.deepEqual(generationChanges(graph, maternal, new Set([3])), [{ personId: 3, from: null, to: 5 }]);
});

test('liên kết chính là con riêng thì tìm dòng thừa tự và dùng người mẹ khi cha vắng mặt', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1 }, { id: 2 }, { id: 3 }],
        families: [{ id: 10, father_id: 1 }, { id: 11, father_id: 99, mother_id: 2 }],
        children: [
            { family_id: 10, person_id: 3, child_type: 'step', is_primary_lineage: 1 },
            { family_id: 11, person_id: 3, child_type: 'heir' },
        ],
    });
    assert.equal(lineageLinkOf(graph, 3).familyId, 11);
    assert.equal(lineageParentOf(graph, 3), 2);
    assert.equal(lineageLinkOf(graph, 1), null);
});

test('chu trình không sinh ra thủy tổ giả, cây rỗng không có thay đổi đời', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1 }, { id: 2 }],
        families: [{ id: 10, father_id: 1 }, { id: 11, father_id: 2 }],
        children: [{ family_id: 10, person_id: 2 }, { family_id: 11, person_id: 1 }],
    });
    const lineage = computeLineage(graph);
    assert.equal(lineage.get(1).inClan, false);
    assert.equal(lineage.get(2).inClan, false);
    assert.deepEqual(generationChanges(buildKinshipGraph()), []);
});
