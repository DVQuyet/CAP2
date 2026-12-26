const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { parseGedcom } = require('../src/modules/genealogy/gedcomParser');

const people = [
    { id: 1, display_name: 'Võ Anh', birth_date: '1970-03', death_date: '2024-02-29', death_date_precision: 'month' },
    { id: 2, display_name: 'Lý Hà', birth_date: '2000-02-29', is_living: 0 },
];
const families = [{ id: 7, mother_id: 1, marriage_date: '1999-12-01', marriage_date_precision: 'month' }];
const children = [{ family_id: 7, person_id: 2 }];
const file = buildGedcom({ people, families, children });

test('Tháng sinh, mất, kết hôn không thêm ngày, ngày nhuận và DEAT Y vẫn phân biệt được', () => {
    const { people: [mother, child], families: [family], warnings } = parseGedcom(Buffer.from(file));
    assert.deepEqual(warnings, []);
    assert.deepEqual([mother.birth_date, mother.birth_date_precision], ['1970-03-01', 'month']);
    assert.deepEqual([mother.death_date, mother.death_date_precision], ['2024-02-01', 'month']);
    assert.deepEqual([family.marriage_date, family.marriage_date_precision], ['1999-12-01', 'month']);
    assert.deepEqual([child.birth_date, child.birth_date_precision], ['2000-02-29', 'exact']);
    assert.deepEqual([child.death_date, child.death_date_precision, child.is_living], [null, 'unknown', 0]);
});

test('Đọc tháng năm có khoảng trắng dư, báo rõ ngày kết hôn không thể lưu', () => {
    const edited = file.replace('MAR 1970', 'mar   1970').replace('DEC 1999', '31 APR 1999');
    const parsed = parseGedcom(Buffer.from(edited));
    assert.equal(parsed.people[0].birth_date_precision, 'month');
    assert.equal(parsed.families[0].marriage_date, null);
    assert.equal(parsed.warnings.length, 1);
    const [warning] = parsed.warnings;
    assert.equal(warning.line, edited.split('\r\n').indexOf('2 DATE 31 APR 1999') + 1);
    assert.equal(warning.code, 'UNREPRESENTABLE_DATE');
    assert.match(warning.message, /kết hôn.*31 APR 1999/);
});

test('Chặn ngày sai khi xuất, nêu trường và bản ghi cần sửa', () => {
    for (const birth_date of ['1900-02-29', '2001-04-31', '1970-03xyz', '0999']) {
        assert.throws(() => buildGedcom({ people: [{ ...people[0], birth_date }] }), /ngày sinh.*@I1@/);
    }
    assert.throws(() => buildGedcom({ people, families: [{ ...families[0], marriage_date: '1999-13' }] }),
        /ngày kết hôn.*@F7@/);
});

test('API xuất trả 422 và chỉ rõ bản ghi cần sửa trước khi tải tệp', async () => {
    const { createMockDb, mockRes } = require('./helpers.mockDb');
    const { exportGedcom } = require('../src/modules/genealogy/gedcom.controller');
    createMockDb(sql => {
        if (/FROM accounts a/.test(sql)) return [[{ clan_id: 1 }]];
        if (/FROM people p LEFT JOIN accounts a/.test(sql)) {
            return [[{ id: 8, display_name: 'Hồ Bình', death_date: '1900-02-29' }]];
        }
        return [[]];
    });
    const res = mockRes();
    await exportGedcom({ user: { id: 9, role_id: 2, role_name: 'manager' }, query: {}, params: {} }, res);
    assert.equal(res.statusCode, 422);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /ngày mất.*@I8@/);
    assert.deepEqual(res.headers, {});
});
