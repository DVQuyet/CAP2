const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { parseGedcom } = require('../src/modules/genealogy/gedcomParser');
const { writeFamilies } = require('../src/modules/genealogy/gedcomFamilies.service');

const names = ['Đỗ Minh Đức', 'Võ Thị Ánh', 'Lê Ngọc Hà', 'Đỗ Hạ', 'Đỗ Tú', 'Đỗ Ái', 'Đỗ An', 'Đỗ Văn Tâm'];
const people = names.map((name, i) => ({ id: i + 1, display_name: name.normalize('NFD') }));
Object.assign(people[0], { birth_date: '1961-09' });
Object.assign(people[7], { birth_date: '1930', death_date: '2015-04' });
const families = [
    { id: 9, father_id: 1, mother_id: 2, marriage_date: '1982' },
    { id: 6, father_id: 8 },
    { id: 3, father_id: 1, mother_id: 3, marriage_date: '1995-12' },
];
const children = [[3, 7], [9, 6], [6, 1], [9, 4], [3, 5]]
    .map(([family_id, person_id]) => ({ family_id, person_id }));
const file = buildGedcom({ people, families, children });

test('Ba hộ hai thế hệ cha mẹ giữ đúng tên Việt, ngày thiếu và thứ tự con khi đổi ID', async () => {
    assert.match(file, /1 FAMC @F6@\r\n1 FAMS @F9@\r\n1 FAMS @F3@/);
    const parsed = parseGedcom(Buffer.from(file));
    assert.deepEqual(parsed.warnings, []);
    assert.deepEqual(parsed.people.map(p => p.display_name), names);
    const [father, , , , , , , grandpa] = parsed.people;
    assert.deepEqual([father.birth_date, father.birth_date_precision], ['1961-09-01', 'month']);
    assert.deepEqual([grandpa.birth_date, grandpa.birth_date_precision], ['1930-01-01', 'year']);
    assert.deepEqual([grandpa.death_date, grandpa.death_date_precision], ['2015-04-01', 'month']);
    const ids = new Map(parsed.people.map((p, i) => [p.importRef, 101 + i]));
    const calls = [];
    const conn = { async query(sql, params) {
        calls.push([/^INSERT INTO (families|children)/.exec(sql)[1], params]);
        return [{ insertId: 70 + calls.length }];
    } };
    const result = { created: { families: 0, children: 0 } };
    await writeFamilies(conn, 8, parsed.families, ids, { families: [], children: [] }, result);
    assert.deepEqual(result.created, { families: 3, children: 5 });
    assert.deepEqual(calls, [
        ['families', [8, 101, 102, '1982-01-01', 'year']],
        ['families', [8, 108, null, null, 'unknown']],
        ['families', [8, 101, 103, '1995-12-01', 'month']],
        ['children', [71, 106, 1, 71, 104, 2, 72, 101, 1, 73, 107, 1, 73, 105, 2]],
    ]);
});

test('CHIL lặp trong một hộ chỉ hiện một lần ở vị trí đầu và báo dòng bị bỏ', () => {
    const edited = file.replace('1 CHIL @I4@', '1 CHIL @I4@\r\n1 CHIL @I6@');
    const parsed = parseGedcom(Buffer.from(edited));
    assert.deepEqual(parsed.families.map(f => f.children), [['@I6@', '@I4@'], ['@I1@'], ['@I7@', '@I5@']]);
    assert.equal(parsed.warnings.length, 1);
    const [warning] = parsed.warnings;
    assert.equal(warning.line, edited.split('\r\n').lastIndexOf('1 CHIL @I6@') + 1);
    assert.equal(warning.code, 'REPEATED_CHILD');
    assert.match(warning.message, /CHIL.*@I6@.*@F9@/);
});
