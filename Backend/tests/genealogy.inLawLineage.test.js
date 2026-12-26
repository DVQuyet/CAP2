const test = require('node:test');
const assert = require('node:assert/strict');
const { buildKinshipGraph } = require('../src/modules/genealogy/core/kinshipGraph');
const { describeInLawRelative } = require('../src/modules/genealogy/core/kinshipInLaw');

// 2 là anh của 3, lấy 4. Người 5 là mẹ nuôi của 4, người 6 là con ruột của 5.
const graph = buildKinshipGraph({
    people: [
        { id: 1 }, { id: 2, gender: 1 }, { id: 3, gender: 1 },
        { id: 4, gender: 2, display_name: 'Hòa' }, { id: 5, gender: 2 }, { id: 6, gender: 1 }, { id: 7 },
    ],
    families: [{ id: 10, father_id: 1 }, { id: 11, father_id: 2, mother_id: 4 }, { id: 12, mother_id: 5 }],
    children: [
        { family_id: 10, person_id: 2, sort_order: 1 }, { family_id: 10, person_id: 3, sort_order: 2 },
        { family_id: 12, person_id: 4, sort_order: 1, child_type: 'adopted' },
        { family_id: 12, person_id: 6, sort_order: 2 },
    ],
});

test('cha mẹ nuôi của chị dâu giữ nhãn nuôi, đúng đời và đúng người nối', () => {
    const relative = describeInLawRelative(graph, 3, 5);
    assert.equal(relative.label, 'mẹ nuôi của chị dâu');
    assert.equal(relative.genealogyLabel, 'mẹ nuôi của chị dâu Hòa');
    assert.equal(relative.relativeGeneration, -1);
    assert.equal(relative.viaPersonId, 4);
});

test('anh em nuôi bên dâu cùng đời không bị gán thành họ hàng huyết thống', () => {
    const relative = describeInLawRelative(graph, 3, 6);
    assert.equal(relative.kind, 'affinal');
    assert.equal(relative.label, 'em nuôi của chị dâu');
    assert.equal(relative.relativeGeneration, 0);
    assert.equal(describeInLawRelative(graph, 3, 7), null);
});
