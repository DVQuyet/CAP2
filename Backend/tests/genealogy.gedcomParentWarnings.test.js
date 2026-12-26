const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const { parseGedcom } = require('../src/modules/genealogy/gedcomParser');

for (const [role, column] of [['HUSB', 'father_id'], ['WIFE', 'mother_id']]) {
    test(`Báo đúng dòng FAMS của phụ huynh bị loại do trùng ${role}`, () => {
        const file = buildGedcom({
            people: [{ id: 1, display_name: 'Phạm An' }, { id: 2, display_name: 'Lê Bình' }],
            families: [{ id: 9, [column]: 1 }],
        });
        const lines = file.split('\r\n');
        const extraMembership = lines.indexOf('0 @F9@ FAM');
        lines.splice(extraMembership, 0, '1 FAMS @F9@');
        const extraParent = lines.indexOf('0 TRLR');
        lines.splice(extraParent, 0, `1 ${role} @I2@`);
        const { warnings } = parseGedcom(Buffer.from(lines.join('\r\n')));
        assert.deepEqual(warnings.map(({ code, line }) => [code, line]), [
            ['REPEATED_PARENT', extraParent + 1], ['FAMILY_MISMATCH', extraMembership + 1],
        ]);
        assert.match(warnings[1].message, /@I2@/);
    });
}
