const test = require('node:test');
const assert = require('node:assert/strict');
const { parseGedcom, GedcomError } = require('../src/modules/genealogy/gedcomParser');

for (const [body, line, message, code = 'STRUCTURE'] of [
    ['', 1, /trống.*0 HEAD/],
    ['0 @I@ INDI\n0 TRLR', 1, /0 HEAD/],
    ['0 HEAD\n0 HEAD\n0 TRLR', 2, /HEAD.*một lần/],
    ['0 HEAD\n0 TRLR\n\n0 @I@ INDI', 4, /sau.*0 TRLR/, 'SYNTAX'],
    ['0 HEAD\n0 @I@ INDI\n3 DATE 1990\n0 TRLR', 3, /cấp 3.*cấp 1/],
    ['0 HEAD\n0 @I@ INDI\n1 DATE 1990\n0 TRLR', 3, /2 DATE.*BIRT.*DEAT/],
    ['0 HEAD\n0 @F@ FAM\n1 MARR\n1 DATE 1990\n0 TRLR', 4, /2 DATE.*MARR/],
    ['0 HEAD\n0 @F@ FAM\n1 HUSB @I@\n2 CHIL @C@\n0 TRLR', 4, /1 CHIL.*@F@/],
    ['0 HEAD\n0 @F@ FAM\n0 CHIL @C@\n0 TRLR', 3, /1 CHIL.*FAM/],
    ['0 HEAD\n0 @I@ INDI\n1 FAM\n0 TRLR', 3, /FAM.*cấp 0/],
    ['0 HEAD\n0 @F@ FAM\n1 @I@ INDI\n0 TRLR', 3, /INDI.*cấp 0/],
]) {
    test('Sai cấu trúc báo đúng dòng và cách sửa ' + message, () => {
        assert.throws(() => parseGedcom(Buffer.from(body.replaceAll('\n', '\r\n'))), error => {
            assert.ok(error instanceof GedcomError);
            assert.equal(error.status, 400);
            assert.equal(error.problem.line, line);
            assert.equal(error.problem.code, code);
            assert.match(error.problem.message, message);
            return true;
        });
    });
}

test('Vẫn đọc DATE trong HEAD, sự kiện và nhãn mở rộng, không đổi vai trò lồng trong MARR', () => {
    const file = [
        '0 HEAD', '1 DATE 2020', '0 @I@ INDI', '1 NAME Hà /Lê/', '1 BIRT', '2 DATE 1975',
        '2 FAMC @P@', '1 _CUSTOM', '2 DATE 1990', '0 @F@ FAM', '1 WIFE @I@',
        '1 MARR', '2 DATE MAY 2001', '2 WIFE', '3 AGE 26y', '0 TRLR',
    ];
    const result = parseGedcom(Buffer.from(file.join('\n')));
    assert.equal(result.people[0].birth_date_precision, 'year');
    assert.equal(result.families[0].marriage_date_precision, 'month');
    assert.equal(result.families[0].wifeRef, '@I@');
});

for (const [record, event] of [['@I1@ INDI', 'BIRT'], ['@I1@ INDI', 'DEAT'], ['@F1@ FAM', 'MARR']]) {
    test(`Không tự chọn giữa hai DATE thuộc cùng một ${event}`, () => {
        const file = ['0 HEAD', '0 ' + record, '1 ' + event, '2 DATE 1980', '2 PLAC Huế', '2 DATE OCT 1981', '0 TRLR'];
        assert.throws(() => parseGedcom(Buffer.from(file.join('\n'))), error =>
            error.problem?.code === 'STRUCTURE' && error.problem.line === 6 &&
            error.problem.message.includes(event) && /DATE.*dòng 4/.test(error.message));
    });
}
