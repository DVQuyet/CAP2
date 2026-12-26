// Xưng hô qua liên kết con nuôi dưỡng (foster) và con riêng (step) khi cây không ghi liên kết nào khác.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/modules/genealogy/core');

const { MALE, FEMALE } = core;
const label = (graph, from, to) => core.describeKinship(graph, from, to)?.label;

// 1 + 2 có con ruột 3; 4 là con theo `type`; 5 là con ruột của 4; 6 là em trai của 1.
function home(type, families = [], children = []) {
    return core.buildKinshipGraph({
        people: [
            { id: 1, gender: MALE }, { id: 2, gender: FEMALE }, { id: 3, gender: MALE, birth_date: '1950-01-01' },
            { id: 4, gender: MALE, birth_date: '1955-01-01' }, { id: 5, gender: FEMALE }, { id: 6, gender: MALE }, { id: 7, gender: MALE },
        ],
        families: [
            { id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 4 }, { id: 12, father_id: 7 }, ...families,
        ],
        children: [
            { family_id: 10, person_id: 3 }, { family_id: 10, person_id: 4, child_type: type }, { family_id: 11, person_id: 5 },
            { family_id: 12, person_id: 1, sort_order: 1 }, { family_id: 12, person_id: 6, sort_order: 2 }, ...children,
        ],
    });
}

test('con nuôi dưỡng xưng hô như con nuôi ở mọi bậc, không nối dòng', () => {
    const graph = home('foster');
    assert.deepEqual([label(graph, 4, 1), label(graph, 1, 4)], ['cha nuôi', 'con nuôi']);
    assert.deepEqual([label(graph, 4, 2), label(graph, 2, 4)], ['mẹ nuôi', 'con nuôi']);
    assert.deepEqual([label(graph, 4, 3), label(graph, 3, 4)], ['anh nuôi', 'em nuôi']);
    assert.deepEqual([label(graph, 5, 1), label(graph, 1, 5)], ['ông nội (theo quan hệ nuôi)', 'cháu nội nuôi']);
    assert.equal(label(graph, 4, 6), 'chú nuôi');
    assert.equal(core.describeKinship(graph, 4, 1).kind, 'adoptive');
    assert.deepEqual(graph.parentIds(4, 'kin'), [], 'dòng họ và số đời vẫn không tính con nuôi dưỡng');
});

test('cháu ruột được chú nuôi dưỡng vẫn gọi là chú', () => {
    const graph = home('biological', [{ id: 13, father_id: 6 }], [{ family_id: 13, person_id: 4, child_type: 'foster' }]);
    assert.deepEqual([label(graph, 4, 6), label(graph, 6, 4)], ['chú', 'cháu']);
});

test('chỉ có liên kết con riêng: cha dượng, mẹ kế, con riêng và anh em kế', () => {
    const graph = home('step');
    assert.deepEqual([label(graph, 4, 1), label(graph, 1, 4)], ['cha dượng', 'con riêng']);
    assert.deepEqual([label(graph, 4, 2), label(graph, 2, 4)], ['mẹ kế', 'con riêng']);
    assert.deepEqual([label(graph, 4, 3), label(graph, 3, 4)], ['anh kế', 'em kế']);
    assert.equal(core.describeKinship(graph, 4, 1).kind, 'step');
});

test('cha dượng không ghi vợ: con riêng và con ruột của ông là anh em kế', () => {
    const graph = core.buildKinshipGraph({
        people: [{ id: 1, gender: MALE }, { id: 2, gender: MALE }, { id: 3, gender: FEMALE }],
        families: [{ id: 10, father_id: 1 }],
        children: [{ family_id: 10, person_id: 2, sort_order: 1 }, { family_id: 10, person_id: 3, sort_order: 2, child_type: 'step' }],
    });
    assert.deepEqual([label(graph, 3, 2), label(graph, 2, 3)], ['anh kế', 'em kế']);
});

test('đã ghi mẹ ruột thì giữ "con riêng của vợ", mẹ ruột không thành mẹ kế', () => {
    const graph = home('step', [{ id: 13, mother_id: 2 }], [{ family_id: 13, person_id: 4 }]);
    assert.deepEqual([label(graph, 4, 1), label(graph, 1, 4)], ['cha dượng', 'con riêng của vợ']);
    assert.deepEqual([label(graph, 4, 2), label(graph, 2, 4)], ['mẹ', 'con trai']);
    assert.equal(label(graph, 4, 3), 'anh trai cùng mẹ khác cha');
});
