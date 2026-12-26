// Người thân bên dâu/rể (core/kinshipInLaw.js): trước đây không có nhãn và đường dự phòng gọi nhầm là "anh họ".
// Hai nhà: Trần (Hùng, em Nam, vợ Nam là Hóa) và Phạm (Hòa, em Cường, vợ Cường là Mơ, mẹ là Sáu); Hùng lấy Hòa.
const test = require('node:test');
const assert = require('node:assert');
const core = require('../src/modules/genealogy/core');

const M = 1;
const F = 2;
const p = (id, name, gender, birth) => ({ id, display_name: name, gender, generation: 1, birth_date: `${birth}-01-01`, birth_date_precision: 'year', is_living: 1 });
const fam = (id, father, mother) => ({ id, father_id: father, mother_id: mother, relationship_status: 'active', union_type: 'marriage' });
const kid = (id, familyId, personId, order) => ({ id, family_id: familyId, person_id: personId, sort_order: order, child_type: 'biological', is_primary_lineage: 1 });

const graph = core.buildKinshipGraph({
    people: [
        p(1, 'Trần Văn Hưng', M, 1930), p(2, 'Nguyễn Thị Hoa', F, 1934),
        p(3, 'Trần Văn Hùng', M, 1958), p(4, 'Trần Văn Nam', M, 1963), p(5, 'Đỗ Thị Hóa', F, 1966),
        p(6, 'Phạm Văn Dũng', M, 1932), p(7, 'Vũ Thị Sáu', F, 1936),
        p(8, 'Phạm Thị Hòa', F, 1960), p(9, 'Phạm Văn Cường', M, 1964), p(10, 'Lý Thị Mơ', F, 1968),
        p(11, 'Hồ Văn Lạ', M, 1970),
    ],
    families: [fam(1, 1, 2), fam(2, 3, 8), fam(3, 4, 5), fam(4, 6, 7), fam(5, 9, 10)],
    children: [kid(1, 1, 3, 1), kid(2, 1, 4, 2), kid(3, 4, 8, 1), kid(4, 4, 9, 2)],
});
const label = (a, b) => core.describeKinship(graph, a, b, { region: 'north' })?.label;

test('người thân của dâu/rể: gọi bằng mô tả, không gọi là anh họ', () => {
    assert.strictEqual(label(4, 9), 'em trai của chị dâu');
    assert.strictEqual(label(9, 4), 'em trai của anh rể');
    assert.strictEqual(label(7, 4), 'em trai của con rể');
    assert.strictEqual(label(4, 7), 'mẹ của chị dâu');
    assert.strictEqual(core.describeKinship(graph, 4, 9).category, 'in_law_relative');
});

test('qua vợ/chồng của mình và vợ/chồng của người thân bên dâu/rể', () => {
    assert.strictEqual(label(10, 4), 'em trai của anh rể', 'Mơ gọi Hùng là anh rể (co_in_law)');
    assert.strictEqual(label(5, 9), 'em trai của chị dâu', 'Hóa gọi Hòa (vợ anh chồng) là chị dâu');
    assert.strictEqual(label(10, 5), 'vợ của em trai của anh rể');
    assert.strictEqual(label(7, 5), 'vợ của em trai của con rể');
});

test('không đổi các nhãn đã có, không gán nhãn cho người không nối với ai', () => {
    assert.strictEqual(label(4, 8), 'chị dâu');
    assert.strictEqual(label(10, 3), 'anh rể');
    assert.strictEqual(label(4, 11), undefined);
    assert.strictEqual(core.describeKinship(graph, 4, 9, { inLaw: false }), null, 'inLaw: false giữ hành vi cũ');
});

test('con của người thân bên dâu/rể', () => {
    const withChild = core.buildKinshipGraph({
        people: [...graph.toRows().people, p(12, 'Trần Văn Khôi', M, 1992)],
        families: graph.toRows().families,
        children: [...graph.toRows().children, kid(5, 3, 12, 1)],
    });
    assert.strictEqual(core.describeKinship(withChild, 9, 12)?.label, 'con trai của em trai của anh rể');
    assert.strictEqual(core.describeKinship(withChild, 12, 9)?.label, 'em trai của bác gái');
});

// Trước đây lõi bỏ trống, trợ lý lần theo chuỗi cạnh: ông nội của chị dâu thành "ông họ", cô của con rể thành "em họ".
test('ông bà, cô chú của dâu rể được mô tả qua người dâu rể, không thành họ hàng của mình', () => {
    const wide = core.buildKinshipGraph({
        ...graph.toRows(),
        people: [...graph.people.values(), p(20, 'Phạm Văn Tổ', M, 1900), p(21, 'Lê Thị Tổ', F, 1905), p(22, 'Phạm Thị Cô', F, 1940)],
        families: [...graph.families.values(), fam(9, 20, 21)],
        children: [...graph.toRows().children, kid(9, 9, 6, 1), kid(10, 9, 22, 2)],
    });
    const name = (a, b) => core.describeKinship(wide, a, b, { region: 'north' }).label;
    assert.deepStrictEqual([name(4, 20), name(4, 21), name(4, 22)], ['ông nội của chị dâu', 'bà nội của chị dâu', 'cô của chị dâu']);
    assert.strictEqual(name(1, 22), 'cô của con dâu');
    assert.strictEqual(name(5, 20), 'ông nội của chị dâu', 'vợ của Nam cũng gọi Hòa là chị dâu');
    assert.strictEqual(name(1, 6), 'thông gia');
});
