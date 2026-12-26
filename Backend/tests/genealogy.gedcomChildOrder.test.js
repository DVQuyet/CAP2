const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { parseGedcom } = require('../src/modules/genealogy/gedcomParser');
const { writeFamilies } = require('../src/modules/genealogy/gedcomFamilies.service');

test('Ghi CHIL theo thứ tự tệp sau con hiện có, không đánh số lại liên kết cũ hoặc đã bỏ qua', async () => {
    const people = ['Vũ An', 'Lê Dung', 'Vũ My', 'Vũ Thảo', 'Vũ Nam', 'Vũ Tú', 'Lê Thương']
        .map((display_name, i) => ({ display_name, id: i + 1 }));
    const families = [{ id: 1, father_id: 1 }, { id: 2, mother_id: 2 }];
    const children = [5, 3, 4, 6, 7].map(person_id => ({ family_id: person_id === 7 ? 2 : 1, person_id }));
    const file = buildGedcom({ people, families, children }).replace('1 CHIL @I5@', '1 CHIL @I5@\r\n1 CHIL @I5@');
    const parsed = parseGedcom(Buffer.from(file));
    const ids = new Map(people.filter(p => p.id !== 4).map(p => [`@I${p.id}@`, p.id]));
    const snapshot = {
        families: [{ id: 71, father_id: 1 }],
        children: [{ family_id: 71, person_id: 3, sort_order: '9' }, { family_id: 71, person_id: 8, sort_order: 2 }],
    };
    const conn = { async query(sql, params) {
        if (sql.startsWith('INSERT INTO families')) return [{ insertId: 72 }];
        assert.match(sql, /^INSERT INTO children \(family_id, person_id, sort_order\)/);
        assert.deepEqual(params, [71, 5, 10, 71, 6, 11, 72, 7, 1]);
    } };
    const result = { created: { families: 0, children: 0 } };
    await writeFamilies(conn, 1, parsed.families, ids, snapshot, result);
    assert.deepEqual(result.created, { families: 1, children: 3 });
});
