const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/modules/genealogy/core');
const { matchKinshipLabel } = require('../src/modules/chatbot/kinshipTermService');
const { buildFixtureRows, MALE, FEMALE } = require('./fixtures/genealogyFixture');

// Mỗi nhà ghi cha, mẹ, rồi các con từ lớn đến nhỏ. Không dùng id để suy thứ bậc.
function tree(men, women, homes, unknown = []) {
    const people = [
        ...men.map((id) => ({ id, gender: MALE })),
        ...women.map((id) => ({ id, gender: FEMALE })),
        ...unknown.map((id) => ({ id })),
    ];
    const families = [];
    const children = [];
    for (const [father_id, mother_id, kids = [], fields] of homes) {
        const id = families.length + 1;
        families.push({ id, father_id, mother_id, ...fields });
        kids.forEach((kid, i) => {
            const child = typeof kid === 'number' ? { person_id: kid } : kid;
            children.push({ family_id: id, sort_order: i + 1, ...child });
        });
    }
    return core.buildKinshipGraph({ people, families, children });
}

function pairs(graph, cases, region = 'north') {
    for (const [a, b, forward, backward] of cases) {
        test(`${region} · ${a} gọi ${b} là ${forward} ↔ ${backward}`, () => {
            const label = (from, to) => core.describeKinship(graph, from, to, { region })?.label;
            assert.deepEqual([label(a, b), label(b, a)], [forward, backward]);
        });
    }
}

// Hai bên của 1 đều có đủ anh, chị, em trai, em gái của cha/mẹ và phối ngẫu.
const family = tree(
    [1, 2, 4, 6, 10, 13, 14, 17, 20, 23, 24, 27, 31, 33, 35, 38, 40, 42, 45, 47, 51, 52, 54],
    [3, 5, 7, 11, 12, 15, 16, 21, 22, 25, 26, 30, 32, 34, 36, 37, 41, 43, 44, 46, 50, 53, 55],
    [
        [4, 5, [10, 12, 2, 14, 16]],
        [6, 7, [20, 22, 3, 24, 26]],
        [2, 3, [40, 41, 1, 42, 43]],
        [10, 11, [50]], [13, 12, [51]], [14, 15, [52]], [17, 16, [53]],
        [20, 21, [54]], [23, 22, [55]], [24, 25], [27, 26],
        [1, 30], [31, 32, [33, 34, 30, 35, 36]], [33, 37], [38, 34],
        [40, 44], [45, 41], [42, 46], [47, 43],
    ],
);

// Nguồn: kinshipNaming.js ancestorTerm, describeConsanguine và chatbot.kinshipDaily.test.js.
pairs(family, [
    [1, 1, 'chính bạn', 'chính bạn'],
    [1, 2, 'cha', 'con trai'],
    [1, 3, 'mẹ', 'con trai'],
    [43, 2, 'cha', 'con gái'],
    [1, 4, 'ông nội', 'cháu nội'],
    [1, 5, 'bà nội', 'cháu nội'],
    [1, 6, 'ông ngoại', 'cháu ngoại'],
    [1, 7, 'bà ngoại', 'cháu ngoại'],
    [1, 40, 'anh trai', 'em trai'],
    [1, 41, 'chị gái', 'em trai'],
    [1, 42, 'em trai', 'anh trai'],
    [1, 43, 'em gái', 'anh trai'],
    [41, 43, 'em gái', 'chị gái'],
]);

// Nguồn: kinshipNaming.js parentSiblingTerm, parentSiblingSpouseTerm, relative_of_spouse.
pairs(family, [
    [1, 10, 'bác', 'cháu'],
    [1, 11, 'bác gái', 'cháu chồng'],
    [1, 12, 'bác', 'cháu'],
    [1, 13, 'bác trai', 'cháu vợ'],
    [1, 14, 'chú', 'cháu'],
    [1, 15, 'thím', 'cháu chồng'],
    [1, 16, 'cô', 'cháu'],
    [1, 17, 'dượng', 'cháu vợ'],
    [1, 20, 'bác', 'cháu'],
    [1, 21, 'bác gái', 'cháu chồng'],
    [1, 22, 'bác', 'cháu'],
    [1, 23, 'bác trai', 'cháu vợ'],
    [1, 24, 'cậu', 'cháu'],
    [1, 25, 'mợ', 'cháu chồng'],
    [1, 26, 'dì', 'cháu'],
    [1, 27, 'dượng', 'cháu vợ'],
]);

// Nguồn: genealogy.kinshipNaming.test.js và bảng vùng trong parentSiblingTerm.
for (const region of ['central', 'south']) {
    const aunt = region === 'central' ? 'o' : 'cô';
    const wife = region === 'central' ? 'mự' : 'mợ';
    pairs(family, [
        [1, 10, 'bác', 'cháu'],
        [1, 12, aunt, 'cháu'],
        [1, 13, 'dượng', 'cháu vợ'],
        [1, 14, 'chú', 'cháu'],
        [1, 16, aunt, 'cháu'],
        [1, 20, 'cậu', 'cháu'],
        [1, 21, wife, 'cháu chồng'],
        [1, 22, 'dì', 'cháu'],
        [1, 23, 'dượng', 'cháu vợ'],
        [1, 25, wife, 'cháu chồng'],
    ], region);
}

// Nguồn: customs/knowledgeKin.js anh_em_ho và genealogy.kinshipNaming.test.js (cả hai ngày sinh).
family.person(1).birth_date = '2025-07-04';
family.person(50).birth_date = '2026-02-16';
pairs(family, [
    [1, 50, 'chị họ', 'em họ'],
    [1, 51, 'anh họ', 'em họ'],
    [1, 52, 'em họ', 'anh họ'],
    [1, 53, 'em họ', 'anh họ'],
    [1, 54, 'anh họ', 'em họ'],
    [1, 55, 'chị họ', 'em họ'],
]);

// Nguồn: kinshipNaming.js affinalFromRelative, relative_of_spouse, co_in_law, co_parent_in_law.
pairs(family, [
    [1, 30, 'vợ', 'chồng'],
    [1, 31, 'bố vợ', 'con rể'],
    [1, 32, 'mẹ vợ', 'con rể'],
    [30, 2, 'bố chồng', 'con dâu'],
    [30, 3, 'mẹ chồng', 'con dâu'],
    [1, 33, 'anh vợ', 'em rể'],
    [1, 34, 'chị vợ', 'em rể'],
    [1, 35, 'em vợ', 'anh rể'],
    [1, 36, 'em vợ', 'anh rể'],
    [30, 40, 'anh chồng', 'em dâu'],
    [30, 41, 'chị chồng', 'em dâu'],
    [30, 42, 'em chồng', 'chị dâu'],
    [1, 44, 'chị dâu', 'em chồng'],
    [1, 45, 'anh rể', 'em vợ'],
    [1, 46, 'em dâu', 'anh chồng'],
    [1, 47, 'em rể', 'anh vợ'],
    [1, 38, 'anh cột chèo', 'em cột chèo'],
    [30, 44, 'chị dâu', 'em dâu'],
    [2, 31, 'thông gia', 'thông gia'],
]);
pairs(family, [[1, 31, 'cha vợ', 'con rể']], 'central');
pairs(family, [
    [30, 2, 'ba chồng', 'con dâu'],
    [1, 31, 'ba vợ', 'con rể'],
    [3, 32, 'sui gia', 'sui gia'],
], 'south');

// Nguồn: genealogy.kinshipInLaw.test.js, kinshipInLaw.js viaInLaw và describeInLawRelative.
pairs(family, [
    [42, 35, 'em trai của chị dâu', 'em trai của anh rể'],
    [42, 32, 'mẹ của chị dâu', 'em trai của con rể'],
    [46, 35, 'em trai của chị dâu', 'vợ của em trai của anh rể'],
]);

// Nguồn: genealogy.core.test.js, kinshipNaming.js collateralTerm và halfSiblingSuffix.
const historical = core.buildKinshipGraph(buildFixtureRows());
pairs(historical, [
    [16, 17, 'em họ', 'anh họ'],
    [16, 12, 'chú họ', 'cháu họ'],
    [16, 6, 'ông chú', 'cháu'],
    [16, 5, 'bà cô', 'cháu'],
    [16, 9, 'bà thím', 'cháu chồng'],
    [16, 15, 'thím họ', 'cháu họ chồng'],
    [16, 19, 'dượng họ', 'cháu họ vợ'],
    [16, 24, 'em dâu họ', 'anh họ chồng'],
    [6, 24, 'cháu dâu', 'ông nội chồng'],
    [1, 2, 'vợ', 'chồng'],
    [1, 3, 'vợ', 'chồng'],
    [7, 2, 'mẹ cả', 'con riêng của chồng'],
    [4, 3, 'dì', 'con riêng của chồng'],
    [4, 7, 'em trai cùng cha khác mẹ', 'anh trai cùng cha khác mẹ'],
    [16, 21, 'em nuôi', 'anh nuôi'],
    [21, 10, 'cha nuôi', 'con thừa tự'],
    [21, 23, 'mẹ', 'con trai'],
]);

// Nguồn: kinshipNaming.js stepParentTerm, step_sibling, spouse và genealogy.core.test.js (tái hôn).
const remarried = tree([1, 3, 5, 7], [2, 4, 6, 8], [
    [1, 2, [3], { relationship_status: 'divorced' }],
    [1, 4], [5, 2, [6]], [7, 4, [8], { relationship_status: 'divorced' }],
]);
remarried.person(3).birth_date = '1975-01-01';
remarried.person(6).birth_date = '1978-01-01';
remarried.person(8).birth_date = '1978-01-01';
pairs(remarried, [
    [1, 2, 'vợ (đã kết thúc)', 'chồng (đã kết thúc)'],
    [3, 4, 'mẹ kế', 'con riêng của chồng'],
    [3, 5, 'cha dượng', 'con riêng của vợ'],
    [3, 6, 'em gái cùng mẹ khác cha', 'anh trai cùng mẹ khác cha'],
    [3, 8, 'em kế', 'anh kế'],
]);

// Nguồn: kinshipGraph.js compareSiblingSeniority và genealogy.kinshipGraph.test.js (thiếu ngày sinh).
const ranked = tree([1, 4], [2, 3, 5], [
    [1, 3, [5], { wife_rank: 2 }], [1, 2, [4], { wife_rank: 1 }],
]);
pairs(ranked, [[5, 4, 'anh trai cùng cha khác mẹ', 'em gái cùng cha khác mẹ']]);

// Nguồn: kinshipNaming.js describeConsanguine và genealogy.kinshipNaming.test.js (người lạ).
const adopted = tree([1, 3, 5], [2, 4], [
    [1, 2, [3, { person_id: 4, child_type: 'adopted' }]],
]);
pairs(adopted, [
    [4, 1, 'cha nuôi', 'con nuôi'],
    [4, 2, 'mẹ nuôi', 'con nuôi'],
    [4, 3, 'anh nuôi', 'em nuôi'],
    [4, 5, undefined, undefined],
]);

// Nguồn: kinshipNaming.js pick, parentSiblingTerm và genealogy.kinshipNaming.test.js (vai chưa rõ).
const unclear = tree([1, 2, 3], [4, 5], [
    [1, null, [2, 3, 4, 5, 6].map((person_id) => ({ person_id, sort_order: 0 }))],
    [2, null, [7]], [null, 4, [8]],
], [6, 7, 8]);
pairs(unclear, [
    [7, 2, 'cha', 'con'],
    [7, 3, 'bác/chú', 'cháu'],
    [7, 5, 'bác/cô', 'cháu'],
    [8, 3, 'bác/cậu', 'cháu'],
    [8, 5, 'bác/dì', 'cháu'],
    [2, 6, 'anh/chị/em', 'anh/em trai'],
    [7, 8, 'anh/chị/em họ', 'anh/chị/em họ'],
]);

// Nguồn: customs/knowledgeKin.js chat_chut_chit, cu_ky và kinshipNaming.js ancestorTerm, descendantTerm.
const line = Array.from({ length: 14 }, (_, i) => i + 1);
const direct = tree(line.slice(1), [1], line.slice(0, -1).map((id) =>
    id === 1 ? [null, 1, [2]] : [id, null, [id + 1]]));
pairs(direct, [
    [4, 1, 'cụ nội', 'chắt'],
    [5, 1, 'kỵ bà', 'chút'],
    [6, 2, 'kỵ ông', 'chút'],
    [6, 1, 'tổ tiên đời thứ 5 (nữ)', 'chít'],
    [7, 1, 'tổ tiên đời thứ 6 (nữ)', 'hậu duệ đời thứ 6'],
    [13, 1, 'tổ tiên đời thứ 12 (nữ)', 'hậu duệ đời thứ 12'],
]);
pairs(direct, [[4, 1, 'bà cố nội', 'chắt'], [5, 1, 'kỵ bà', 'chút']], 'central');
pairs(direct, [[5, 2, 'ông cố nội', 'chắt'], [5, 1, 'bà sơ', 'chút']], 'south');

// Nguồn: kinshipNaming.js collateralTerm, prefix, affinalFromRelative và genealogy.core.test.js.
const branches = tree([1, 3, 4, 5, 8, 9], [2, 6, 7, 10, 11], [
    [1, 2, [3, 4]],
    [3, null, [5]],
    [5, null, [6]],
    [null, 6, [7]],
    [null, 7, [8]],
    [4, 11, [9]],
    [9, 10],
]);
pairs(branches, [
    [7, 5, 'ông ngoại', 'cháu ngoại'],
    [8, 5, 'cụ ngoại', 'chắt'],
    [7, 4, 'cụ chú', 'chắt'],
    [7, 11, 'cụ thím', 'chắt chồng'],
    [7, 9, 'ông chú họ', 'cháu họ'],
    [7, 10, 'bà thím họ', 'cháu họ chồng'],
    [8, 9, 'cụ chú họ', 'chắt họ'],
]);
pairs(branches, [[8, 5, 'ông cố ngoại', 'chắt']], 'south');

// Nguồn: kinshipNaming.js ancestor và descendant thêm dấu hiệu nuôi khi qua nhiều đời.
const adoptiveLine = tree([1, 2], [3, 4], [
    [1, null, [{ person_id: 2, child_type: 'adopted' }]],
    [2, null, [3]],
    [null, 3, [4]],
]);
pairs(adoptiveLine, [
    [3, 1, 'ông nội (theo quan hệ nuôi)', 'cháu nội nuôi'],
    [4, 1, 'cụ ngoại (theo quan hệ nuôi)', 'chắt nuôi'],
]);

// Nguồn: kinshipNaming.js commonAncestry và kinshipGraph.js nearestCommonAncestors, maxDepth mỗi nhánh.
test('tổ tiên cách 13 đời nằm ngoài phạm vi tìm kiếm mặc định của lõi', () => {
    assert.equal(core.describeKinship(direct, 14, 1), null);
    assert.equal(direct.nearestCommonAncestors(14, 1, { maxDepth: 13 })[0].depthA, 13);
});

// Nguồn: relationRules.js checkChildLink và genealogy.kinshipGraph.test.js (vòng tổ tiên).
test('vòng qua con nuôi bị chặn, không lấy chính mình làm tổ tiên', () => {
    const loop = tree([1, 2, 3], [], [
        [1, null, [2]], [2, null, [3]], [3, null, [{ person_id: 1, child_type: 'adopted' }]],
    ]);
    assert.ok(core.classifyIssues(core.validateGraph(loop)).blocking.some((x) => x.code === 'ANCESTOR_LOOP'));
    assert.equal(loop.ancestorsWithDepth(1, { kind: 'kin' }).has(1), false);
    assert.equal(core.describeKinship(loop, 1, 1).label, 'chính bạn');
});

// Nguồn: kinshipGraph.js compareSiblingSeniority, dates.js compareBirth và genealogy.core.test.js.
test('ngày chắc chắn thắng con thứ, khoảng ngày giao nhau thì xét con thứ', () => {
    const graph = tree([1, 2, 3], [], [[1, null, [2, 3]]]);
    Object.assign(graph.person(2), { birth_date: '1900-06-15', birth_date_precision: 'exact' });
    Object.assign(graph.person(3), { birth_date: '1900-01-01', birth_date_precision: 'exact' });
    assert.equal(core.describeKinship(graph, 2, 3).label, 'anh trai');
    graph.person(3).birth_date_precision = 'year';
    assert.equal(core.describeKinship(graph, 2, 3).label, 'em trai');
});

// Nguồn: genealogy.kinshipGraph.test.js (giữ cả hai tổ tiên ngang độ sâu), kinshipNaming.js commonAncestry.
test('hai nhánh cùng độ dài, đảo thứ tự nhập vẫn giữ hai tổ tiên chung', () => {
    const graph = tree([1, 3, 5, 7, 8], [2, 4, 6], [
        [1, null, [4, 3]], [null, 2, [6, 5]], [3, 6, [7]], [5, 4, [8]],
    ]);
    const rows = graph.toRows();
    rows.families.reverse();
    rows.children.reverse();
    for (const g of [graph, core.buildKinshipGraph(rows)]) {
        for (const [a, b] of [[7, 8], [8, 7]]) {
            const matches = g.nearestCommonAncestors(a, b);
            assert.deepEqual(new Set(matches.map((x) => x.ancestorId)), new Set([1, 2]));
            assert.equal(core.describeKinship(g, a, b).category, 'cousin');
        }
    }
});

// Nguồn: genealogy.kinshipNaming.test.js (chưa biết vai thì giữ các khả năng). Trước đây hai người cùng gọi nhau là "anh họ".
test('anh em họ qua hai nhánh có vai ngược nhau: không ai được chốt là anh', () => {
    // Cha của 7 (3) là anh cha của 8 (5); mẹ của 7 (6) là chị mẹ của 8 (4). Đảo một bên thì hai nhánh trái nhau.
    const cousins = (motherOrder) => tree([1, 3, 5, 7, 8], [2, 4, 6], [
        [1, null, [3, 5]], [null, 2, motherOrder], [3, 6, [7]], [5, 4, [8]],
    ]);
    const both = (graph) => [[7, 8], [8, 7]].map(([a, b]) => core.describeKinship(graph, a, b).label);
    assert.deepEqual(both(cousins([6, 4])), ['em họ', 'anh họ']);
    assert.deepEqual(both(cousins([4, 6])), ['anh/em họ', 'anh/em họ']);
});

// Nguồn: kinshipNaming.js commonAncestry ưu tiên blood trước kin dù nhánh nuôi gần hơn.
test('vừa là cháu ruột vừa là con thừa tự, lõi chọn huyết thống hai chiều', () => {
    const graph = tree([1, 2, 3, 4], [], [
        [1, null, [2, 3]],
        [2, null, [4]],
        [3, null, [{ person_id: 4, child_type: 'heir', is_primary_lineage: 1 }]],
    ]);
    assert.equal(core.describeKinship(graph, 4, 3).label, 'chú');
    assert.equal(core.describeKinship(graph, 3, 4).label, 'cháu');
});

// Nguồn: kinshipNaming.js parentSiblingTerm (Bắc: cả anh và chị của mẹ đều là bác).
test('biết là anh hoặc chị của mẹ thì không cần đoán giới tính', () => {
    const graph = tree([1, 4], [3], [[1, null, [2, 3]], [null, 3, [4]]], [2]);
    assert.equal(core.describeKinship(graph, 4, 2, { region: 'north' }).label, 'bác');
});

test('anh chị em của cha mẹ chưa rõ giới: gộp đúng cách gọi của nam và nữ theo vai và vùng', () => {
    const term = (parent, seniority, region) => core.parentSiblingTerm({}, parent, seniority, region);
    assert.deepEqual(['senior', 'junior', null].map((rank) => term(MALE, rank, 'north')), ['bác', 'chú/cô', 'bác/chú/cô']);
    assert.deepEqual(['senior', 'junior', null].map((rank) => term(FEMALE, rank, 'north')), ['bác', 'cậu/dì', 'bác/cậu/dì']);
    assert.deepEqual(['senior', 'junior', null].map((rank) => term(MALE, rank, 'south')), ['bác/cô', 'chú/cô', 'bác/chú/cô']);
    assert.deepEqual(['senior', 'junior'].map((rank) => term(MALE, rank, 'central')), ['bác/o', 'chú/o']);
    assert.equal(term(FEMALE, 'senior', 'south'), 'cậu/dì');
});

// Nguồn: vietnameseKinshipRuleSet.js parent_in_law giữ bố/mẹ khi chưa rõ giới tính. Codex chờ "bố/mẹ vợ" cho cả ca đầu,
// nhưng 3 đứng ở vai cha (father_id) nên phải là bố vợ, cùng quy tắc với ca "cha chưa điền giới tính" của file chatbot.
test('cha mẹ vợ chưa rõ giới: theo vai cha/mẹ trong gia đình, vai trái nhau thì giữ hai khả năng', () => {
    const father = tree([1], [2], [[1, 2], [3, null, [2]]], [3]);
    assert.equal(core.describeKinship(father, 1, 3).label, 'bố vợ');
    const unclearRole = tree([1], [2, 4], [[1, 2], [3, null, [2]], [null, 3, [4]]], [3]);
    assert.equal(core.describeKinship(unclearRole, 1, 3).label, 'bố/mẹ vợ');
});

test('hồ sơ thiếu giới tính vẫn xưng hô theo vai cha/mẹ, dữ liệu gốc không đổi', () => {
    const graph = tree([4], [5], [[1, 2, [3, 4]], [3, 6, [5]]], [1, 2, 3, 6]);
    const label = (a, b) => core.describeKinship(graph, a, b, { region: 'north' }).label;
    assert.deepEqual([label(5, 3), label(5, 6), label(5, 1), label(5, 2)], ['cha', 'mẹ', 'ông nội', 'bà nội']);
    assert.deepEqual([label(3, 6), label(6, 3), label(1, 5)], ['vợ', 'chồng', 'cháu nội']);
    assert.equal(graph.person(3).gender, null);
    assert.equal(graph.toRows().people.some((row) => 'roleGender' in row), false);
    const swapped = tree([1], [], [[2, 1, [3]]], [2, 3]);
    assert.equal(core.describeKinship(swapped, 3, 2).label, 'cha/mẹ', 'mẹ ghi là nam: có thể nhập đảo vai, không đoán');
});

// Nguồn: genealogy.kinshipNaming.test.js (giữ các khả năng), kinshipTermService.js labelAlternatives.
for (const [a, b, key] of [[2, 3, 'anh trai'], [2, 5, 'chị gái']]) {
    test(`chưa biết thứ tự vẫn tìm được khả năng ${key}`, {
        todo: 'Khi tách dấu / chỉ phần cuối giữ hậu tố trai hoặc gái',
    }, () => {
        const rel = core.describeKinship(unclear, a, b);
        assert.equal(matchKinshipLabel(rel, key, unclear.person(b).gender)?.uncertain, true);
    });
}

// Nguồn: kinshipNaming.js theo vùng, lexicon/kinship.js và vietnameseKinshipRules.js KINSHIP_ALIASES.
for (const [region, id, key] of [
    ['central', 16, 'cô'],
    ['central', 25, 'mợ'],
    ['south', 31, 'cha vợ'],
]) {
    test(`${region} · tìm bằng từ chuẩn "${key}" phải nhận được nhãn địa phương`, {
        todo: 'Bộ tra nguyên nhãn chưa nhận dạng địa phương do lõi trả về',
    }, () => {
        const rel = core.describeKinship(family, 1, id, { region });
        assert.ok(matchKinshipLabel(rel, key, family.person(id).gender), rel.label);
    });
}
