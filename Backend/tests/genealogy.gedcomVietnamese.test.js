const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { parseGedcom } = require('../src/modules/genealogy/gedcomParser');

test('Tên Việt điền thiếu cột vẫn giữ phần khớp tên hiển thị, kể cả họ kép và Unicode tách dấu', () => {
    const people = [
        { id: 1, surname: 'Tôn Nữ', display_name: 'Tôn Nữ Ngọc Ánh'.normalize('NFD') },
        { id: 2, first_name: 'Đạt', display_name: 'Đỗ Quang Đạt' },
        { id: 3, surname: 'Lê', first_name: 'Thư', display_name: 'Lê Anh Thư' },
        { id: 4, middle_name: 'Thị', display_name: 'Hà Thị Huệ' },
        { id: 5, surname: 'Vũ', first_name: 'An', display_name: 'Bác Sáu' },
        { id: 6, first_name: 'Minh Anh', display_name: 'Minh Anh' },
    ];
    const out = parseGedcom(Buffer.from(buildGedcom({ people })));
    assert.deepEqual(out.warnings, []);
    assert.deepEqual(out.people.map(p => [p.display_name, p.surname]), [
        ['Tôn Nữ Ngọc Ánh', 'Tôn Nữ'], ['Đỗ Quang Đạt', 'Đỗ'], ['Lê Anh Thư', 'Lê'],
        ['Hà Thị Huệ', 'Hà'], ['Vũ An', 'Vũ'], ['Minh Anh', null],
    ]);
});

test('Ngày chưa đầy đủ không tăng độ chính xác, cảnh báo nêu đúng ngày và dòng khi sửa hỏng tệp', () => {
    const people = [{ id: 1, display_name: 'Đỗ Uyên', birth_date: '1938-08', death_date: '2010',
        death_date_precision: 'approximate' }];
    const file = buildGedcom({ people, families: [{ id: 4, mother_id: 1, marriage_date: '1960' }] });
    const { people: [person], families: [family], warnings } = parseGedcom(Buffer.from(file));
    assert.deepEqual([person.birth_date, person.birth_date_precision], ['1938-08-01', 'month']);
    assert.deepEqual([person.death_date, person.death_date_precision], ['2010-01-01', 'approximate']);
    assert.deepEqual([family.marriage_date, family.marriage_date_precision], ['1960-01-01', 'year']);
    assert.deepEqual(warnings.map(w => w.code), ['APPROXIMATE_DATE']);
    const broken = file.replace('AUG 1938', '31 FEB 1938');
    const invalid = parseGedcom(Buffer.from(broken));
    const warning = invalid.warnings.find(w => w.code === 'UNREPRESENTABLE_DATE');
    assert.equal(invalid.people[0].birth_date, null);
    assert.equal(broken.split('\r\n')[warning.line - 1], '2 DATE 31 FEB 1938');
    assert.match(warning.message, /31 FEB 1938/);
});
