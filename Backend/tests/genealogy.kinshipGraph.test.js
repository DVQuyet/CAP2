const test = require('node:test');
const assert = require('node:assert/strict');
const { KinshipGraph, toFamilyId, toId } = require('../src/modules/genealogy/core/kinshipGraph');

const people = [1, 2, 3, 4, 5, 6].map((id) => ({ id }));

test('id âm chỉ dành cho gia đình nháp, liên kết trùng hoặc thiếu gia đình không tạo thêm con', () => {
    assert.equal(toId('-7'), null);
    assert.equal(toFamilyId('-7'), -7);
    assert.equal(toFamilyId(0), null);
    const graph = new KinshipGraph({
        people,
        families: [{ family_id: '-7', father_id: '1' }],
        children: [
            { family_id: -7, person_id: '2' },
            { familyId: '-7', personId: 2 },
            { family_id: 99, person_id: 2 },
        ],
    });
    assert.equal(graph.parentLinks(2).length, 1);
    assert.deepEqual(graph.childIds(1), [2]);
    assert.deepEqual(graph.parentIds(2), [1]);
});

test('dòng chính ưu tiên ruột, nhưng cờ thừa tự không thay đổi huyết thống', () => {
    const families = [{ id: 10, father_id: 1 }, { id: 11, mother_id: 2 }];
    const children = [
        { family_id: 10, person_id: 3, child_type: ' HEIR ' },
        { family_id: 11, person_id: 3, child_type: 'unknown' },
    ];
    const original = new KinshipGraph({ people, families, children });
    assert.deepEqual(original.parentIds(3, 'lineage'), [2]);
    const rows = original.toRows();
    rows.children[0].is_primary_lineage = 1;
    rows.children[1].is_primary_lineage = 0;
    const draft = new KinshipGraph(rows);
    assert.deepEqual(draft.parentIds(3, 'lineage'), [1]);
    assert.deepEqual(draft.parentIds(3, 'blood'), [2]);
    assert.deepEqual(draft.childIds(1, 'adoptive'), [3]);
    assert.deepEqual(original.parentIds(3, 'lineage'), [2]);
});

test('vòng tổ tiên không đưa chính mình vào tập tổ tiên hay hậu duệ', () => {
    const graph = new KinshipGraph({
        people,
        families: [1, 2, 3].map((id) => ({ id, father_id: id })),
        children: [
            { family_id: 1, person_id: 2 },
            { family_id: 2, person_id: 3 },
            { family_id: 3, person_id: 1 },
        ],
    });
    assert.deepEqual(graph.descendantIds(1), new Set([2, 3]));
    assert.deepEqual(graph.ancestorsWithDepth(1), new Map([
        [3, { depth: 1, via: 1 }], [2, { depth: 2, via: 3 }],
    ]));
    assert.equal(graph.isAncestor(1, 1), false);
});

test('giữ cả hai tổ tiên chung ngang độ sâu và đúng nhánh đi xuống mỗi bên', () => {
    const graph = new KinshipGraph({
        people,
        families: [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3 }, { id: 12, mother_id: 4 }],
        children: [
            { family_id: 10, person_id: 3 }, { family_id: 10, person_id: 4 },
            { family_id: 11, person_id: 5 }, { family_id: 12, person_id: 6 },
        ],
    });
    assert.deepEqual(graph.nearestCommonAncestors(5, 6, { maxDepth: 1 }), []);
    const common = graph.nearestCommonAncestors(5, 6);
    assert.deepEqual(new Set(common.map((item) => item.ancestorId)), new Set([1, 2]));
    for (const item of common) {
        assert.deepEqual([item.depthA, item.depthB, item.branchA, item.branchB], [2, 2, 3, 4]);
    }
    assert.deepEqual(graph.nearestCommonAncestors(3, 5), [
        { ancestorId: 3, depthA: 0, depthB: 1, branchA: null, branchB: 5 },
    ]);
});

test('khác mẹ và thiếu ngày sinh thì xét thứ hạng vợ, không so con thứ giữa hai nhà', () => {
    const graph = new KinshipGraph({
        people,
        families: [
            { id: 10, father_id: 1, mother_id: 2, wife_rank: 2 },
            { id: 11, father_id: 1, mother_id: 3, wife_rank: 1 },
        ],
        children: [{ family_id: 10, person_id: 4, sort_order: 1 }, { family_id: 11, person_id: 5, sort_order: 2 }],
    });
    assert.deepEqual(graph.spouseIds(1), [3, 2]);
    assert.equal(graph.siblingKind(4, 5), 'half_paternal');
    assert.equal(graph.compareSiblingSeniority(4, 5), 1);
    assert.equal(graph.compareSiblingSeniority(5, 4), -1);
    assert.equal(graph.compareSiblingSeniority(5, 6), null);
});
