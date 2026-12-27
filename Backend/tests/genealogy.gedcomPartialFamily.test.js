const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { parseGedcom } = require('../src/modules/genealogy/gedcomParser');
const { writeFamilies } = require('../src/modules/genealogy/gedcomFamilies.service');

const people = ['Hồ Hạ', 'Hồ Nam', 'Lê Tú', 'Lê Mai', 'Bùi An'].map((display_name, i) => ({ id: i + 1, display_name }));
function roundTrip(families, skipped = []) {
    const children = families.map(({ id }, index) => ({ family_id: id, person_id: index ? 4 : 2 }));
    const parsed = parseGedcom(Buffer.from(buildGedcom({ people, families, children })));
    const ids = new Map(people.filter(p => !skipped.includes(p.id)).map(p => ['@I' + p.id + '@', 100 + p.id]));
    const writes = [];
    const conn = { async query(sql, params) {
        const table = /^INSERT INTO (families|children)/.exec(sql)[1];
        writes.push([table, params]);
        return [{ insertId: 70 + writes.length }];
    } };
    const save = (existing = []) => writeFamilies(conn, 8, parsed.families, ids,
        { families: existing, children: [] }, { created: { families: 0, children: 0 } });
    return { parsed, save, writes };
}

test('Ghi đúng hộ chỉ có mẹ và hộ chỉ có cha sau khi cấp lại ID', async () => {
    const { save, writes } = roundTrip([
        { id: 1, mother_id: 1, marriage_date: '1987-11' }, { id: 2, father_id: 3 },
    ]);
    await save([{ id: 56, father_id: 103, mother_id: null }]);
    assert.deepEqual(writes, [
        ['families', [8, null, 101, '1987-11-01', 'month']],
        ['children', [71, 102, 1, 56, 104, 1]],
    ]);
});

test('Không gắn con vào hộ có cùng một người nhưng ngược vai trò cha mẹ', async () => {
    const { parsed, save, writes } = roundTrip([{ id: 1, mother_id: 1 }]);
    await assert.rejects(save([{ id: 56, father_id: 101, mother_id: null }]), error =>
        error.problem.code === 'INVALID_FAMILY' && error.problem.line === parsed.families[0].line &&
        /vai trò cha mẹ.*@F1@/.test(error.message));
    assert.deepEqual(writes, []);
});

test('Bỏ qua hai người cha không được tự gộp con của hai hộ có cùng mẹ', async () => {
    const { parsed, save, writes } = roundTrip([
        { id: 1, father_id: 3, mother_id: 1 }, { id: 2, father_id: 5, mother_id: 1 },
    ], [3, 5]);
    await assert.rejects(save(), error => error.problem.code === 'INVALID_FAMILY' &&
        error.problem.line === parsed.families[1].line && /@F1@.*@F2@/.test(error.message));
    assert.ok(!writes.some(([table]) => table === 'children'));
});

test('Mã mẹ trống hoặc trỏ sai không được biến thành hộ mồ côi khi ghi', async () => {
    const source = buildGedcom({ people, families: [{ id: 3, mother_id: 1 }],
        children: [{ family_id: 3, person_id: 2 }] });
    for (const target of ['', '@F3@', '@I99@']) {
        const edited = source.replace('1 WIFE @I1@', ('1 WIFE ' + target).trim());
        const { families, warnings } = parseGedcom(Buffer.from(edited));
        const warning = warnings.find(w => w.code === 'INVALID_PERSON_REF');
        assert.equal(warning.line, edited.split('\r\n').findIndex(line => line.startsWith('1 WIFE')) + 1);
        assert.match(warning.message, /WIFE.*@F3@/);
        assert.ok(warning.message.includes(target || 'trống'));
        assert.ok(warnings.some(w => w.code === 'NO_PARENTS' && w.message.includes('bỏ qua')));
        const conn = { query() { assert.fail('Không được ghi hộ hoặc liên kết con'); } };
        await writeFamilies(conn, 8, families, new Map([['@I2@', 102]]),
            { families: [], children: [] }, { created: { families: 0, children: 0 } });
    }
});

test('Thiếu mã con báo đúng hộ và dòng, vẫn giữ liên kết với con còn lại', () => {
    const source = buildGedcom({ people, families: [{ id: 3, father_id: 1 }],
        children: [{ family_id: 3, person_id: 2 }, { family_id: 3, person_id: 4 }] });
    const edited = source.replace('1 CHIL @I2@', '1 CHIL');
    const { families, warnings } = parseGedcom(Buffer.from(edited));
    const warning = warnings.find(w => w.code === 'INVALID_PERSON_REF');
    assert.equal(warning.line, edited.split('\r\n').indexOf('1 CHIL') + 1);
    assert.match(warning.message, /CHIL.*@F3@.*trống/);
    assert.deepEqual(families[0].children, ['@I4@']);
});

test('Báo mã hộ và người nếu một người vừa là cha vừa là mẹ hoặc là con của chính mình', () => {
    assert.throws(() => buildGedcom({ people, families: [{ id: 7, father_id: 1, mother_id: '1' }] }),
        /@F7@.*@I1@.*cha.*mẹ/);
    for (const parent of ['father_id', 'mother_id']) {
        assert.throws(() => buildGedcom({ people, families: [{ id: 8, [parent]: 2 }],
            children: [{ family_id: 8, person_id: '2' }] }), /@F8@.*@I2@.*con.*chính mình/);
    }
});
