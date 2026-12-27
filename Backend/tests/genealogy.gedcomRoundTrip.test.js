const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { parseGedcom } = require('../src/modules/genealogy/gedcomParser');

test('Xuất nhiều hộ chỉ đọc mã hộ mỗi liên kết một lần và giữ thứ tự con riêng từng hộ', () => {
    const people = ['Đỗ Thị Ánh', 'Lê Văn Đạt', 'Lê Minh Tâm', 'Đỗ Xuân', 'Lê Mai']
        .map((display_name, index) => ({ id: index + 1, display_name }));
    const families = [{ id: 7, mother_id: 1 }, { id: '8', father_id: '2' }, { id: 9 }];
    let reads = 0;
    const children = [['8', 5], ['7', 4], [8, '3'], [8, 5], [7, 99], [9, 99], [99, 1]]
        .map(([id, person_id]) => ({ get family_id() { reads++; return id; }, person_id }));
    const out = parseGedcom(Buffer.from(buildGedcom({ people, families, children })));
    assert.deepEqual(out.warnings, []);
    assert.deepEqual(out.families.map(f => [f.importRef, f.husbandRef, f.wifeRef, f.children]), [
        ['@F7@', null, '@I1@', ['@I4@']],
        ['@F8@', '@I2@', null, ['@I5@', '@I3@']],
    ]);
    assert.ok(reads <= children.length, `Đọc mã hộ ${reads} lần cho ${children.length} liên kết`);
});
