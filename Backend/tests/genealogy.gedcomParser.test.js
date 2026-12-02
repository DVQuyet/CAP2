const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { parseGedcom, MAX_BYTES } = require('../src/modules/genealogy/gedcomParser');

const parse = (text) => parseGedcom(Buffer.from(text));
const wrapped = (body) => ['0 HEAD', '1 CHAR UTF-8', body, '0 TRLR'].join('\n');

test('xuất rồi nhập giữ đúng người, hộ, các vai trò và thứ tự con', () => {
    const bio = 'a'.repeat(199) + '@' + 'b'.repeat(230) + '\nGhi tiếp';
    const people = ['Nguyễn Văn An', 'Lê Thị Hoa', 'Nguyễn Văn Dũng', 'Nguyễn Thị Lan']
        .map((display_name, i) => ({ id: i + 1, display_name, bio }));
    const families = [{ id: 8, father_id: 1, mother_id: 2, marriage_date: '1970-05-01', marriage_date_precision: 'month' }];
    const children = [4, 3].map((id) => ({ family_id: 8, person_id: id }));
    const out = parse(buildGedcom({ people, families, children }));
    assert.deepEqual(out.warnings, []);
    assert.equal(out.people.length, 4);
    assert.equal(out.families.length, 1);
    assert.deepEqual(out.people.map((p) => p.display_name), people.map((p) => p.display_name));
    const [p] = out.people;
    assert.equal(p.surname, 'Nguyễn');
    assert.equal(p.middle_name, 'Văn');
    assert.equal(p.first_name, 'An');
    assert.equal(p.bio, bio);
    const [f] = out.families;
    assert.equal(f.husbandRef, '@I1@');
    assert.equal(f.wifeRef, '@I2@');
    assert.deepEqual(f.children, ['@I4@', '@I3@']);
    assert.equal(f.marriage_date_precision, 'month');
    assert.equal(f.marriage_date, '1970-05-01');
});

test('ngày Gregorian, ngày không diễn đạt được và tên thiếu có dòng cảnh báo chính xác', () => {
    for (const [raw, date, precision] of [
        ['29 FEB 2000', '2000-02-29', 'exact'], ['29 FEB 1900', null, 'unknown'],
        ['APR 1930', '1930-04-01', 'month'], ['1930', '1930-01-01', 'year'],
        ['ABT 1930', '1930-01-01', 'approximate'], ['BEF 1930', null, 'unknown'],
        ['AFT 1930', null, 'unknown'], ['BET 1930 AND 1940', null, 'unknown'], ['XUÂN 1930', null, 'unknown'],
    ]) {
        const { people: [p], warnings } = parse(wrapped('0 @A@ INDI\n1 BIRT\n2 DATE ' + raw + '\n2 PLAC Huế\n1 DEAT Y'));
        assert.equal(p.birth_date, date);
        assert.equal(p.birth_date_precision, precision);
        assert.equal(p.birth_place, 'Huế');
        assert.equal(p.is_living, 0);
        assert.ok(warnings.some((w) => w.code === 'MISSING_NAME' && w.line === 3));
        if (!date || precision === 'approximate') assert.ok(warnings.some((w) => w.line === 5 && w.message.includes(raw)));
    }
});

test('tệp hỏng, sai bảng mã, sai xref và giới hạn', () => {
    for (const [text, line] of [
        ['0 TRLR', 1], ['0 HEAD\n1 CHAR ANSEL\n0 TRLR', 2], ['0 HEAD\n2 NAME lỗi\n0 TRLR', 2],
        ['0 HEAD\n0 @A@ INDI\n0 @A@ FAM\n0 TRLR', 3], ['0 HEAD\n0 TRLR\n0 @A@ INDI', 3],
        ['0 HEAD\n0 INDI\n0 TRLR', 2], ['0 HEAD\n1 CHAR UTF-8', 2],
    ]) assert.throws(() => parse(text), (e) => e.problem.line === line);
    const exact = Buffer.from('0 HEAD\n0 TRLR\n'.padEnd(MAX_BYTES, ' '));
    assert.deepEqual(parseGedcom(exact).people, []);
    assert.throws(() => parseGedcom(Buffer.alloc(MAX_BYTES + 1)), (e) => e.status === 413);
    const records = Array.from({ length: 5001 }, (_, i) => '0 @I' + i + '@ INDI');
    assert.equal(parse(wrapped(records.slice(0, 5000).join('\n'))).people.length, 5000);
    assert.throws(() => parse(wrapped(records.join('\n'))), (e) => e.status === 413 && e.problem.line === 5003);
    const { warnings } = parse(wrapped('0 @F@ FAM\n1 CHIL @X@'));
    assert.ok(warnings.some((w) => w.line === 4 && w.code === 'INVALID_PERSON_REF'));
});
