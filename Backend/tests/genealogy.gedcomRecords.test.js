const test = require('node:test');
const assert = require('node:assert/strict');
const { GedcomError, parseGedcom } = require('../src/modules/genealogy/gedcomParser');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');

function records(...lines) {
    return parseGedcom(Buffer.from(['0 HEAD', ...lines, '0 TRLR'].join('\r\n')));
}

test('tên tách dấu Unicode dùng SURN/GIVN thay vì tên thô và cảnh báo tên phụ đúng dòng', () => {
    const { people, warnings } = records(
        '0 @I1@ INDI', '1 NAME A /B/', '2 SURN Nguyễn'.normalize('NFD'),
        '2 GIVN Thị Ánh'.normalize('NFD'), '1 NAME Tên khác',
    );
    const [person] = people;
    assert.equal(person.display_name, 'Nguyễn Thị Ánh');
    assert.deepEqual([person.surname, person.middle_name, person.first_name], ['Nguyễn', 'Thị', 'Ánh']);
    assert.deepEqual(warnings.map(({ code, line }) => [code, line]), [['ALTERNATE_NAME', 6]]);
});

test('xuất nhập hồ sơ thiếu ngày giữ nguyên năm sinh, không tự sinh ngày mất', () => {
    const text = buildGedcom({ people: [{
        id: 2, display_name: 'Đỗ Thị Hà', birth_date: '1940-01-01', birth_date_precision: 'year',
        is_living: 0, death_date: null,
    }] });
    const { people: [person] } = parseGedcom(Buffer.from(text));
    assert.equal(person.display_name, 'Đỗ Thị Hà');
    assert.deepEqual([person.birth_date, person.birth_date_precision], ['1940-01-01', 'year']);
    assert.deepEqual([person.death_date, person.death_date_precision], [null, 'unknown']);
});

test('liên kết ngược sai vai trò và phụ huynh lặp có mã, dòng riêng', () => {
    const result = records(
        '0 @A@ INDI', '1 NAME An /Đỗ/', '1 FAMC @F@',
        '0 @B@ INDI', '1 NAME Bình /Lê/',
        '0 @F@ FAM', '1 HUSB @A@', '1 HUSB @B@',
    );
    assert.equal(result.families[0].husbandRef, '@A@');
    assert.deepEqual(result.warnings.map(({ code, line }) => [code, line]), [
        ['REPEATED_PARENT', 9], ['FAMILY_MISMATCH', 4],
    ]);
});

test('UTF-8 hỏng sau CRLF báo dòng chứa byte lỗi', () => {
    const broken = Buffer.concat([Buffer.from('0 HEAD\r\n0 @I@ INDI\r\n1 NAME '), Buffer.from([255])]);
    assert.throws(() => parseGedcom(broken), (error) =>
        error instanceof GedcomError && error.problem.code === 'ENCODING' && error.problem.line === 3);
});

test('từ chối phiên bản khác và dòng nối không có bản ghi cha', () => {
    const problemAt = (code, line) => (error) =>
        error instanceof GedcomError && error.problem.code === code && error.problem.line === line;
    assert.throws(() => records('1 GEDC', '2 VERS 7.0'), problemAt('VERSION', 3));
    assert.throws(() => records('0 CONT thiếu'), problemAt('CONTINUATION', 2));
});
