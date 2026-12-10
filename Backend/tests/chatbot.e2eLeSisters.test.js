// Dữ liệu đo "chị hai" (scripts/chatbot-e2e/datasetLeSisters.js): chỉ bản sao có thêm chị của Na, họ Lê gốc giữ nguyên.
const test = require('node:test');
const assert = require('node:assert');
const buildLeSisters = require('../scripts/chatbot-e2e/datasetLeSisters');

const le = {
    clanId: 14,
    me: 13,
    people: [
        { id: 13, clan_id: 14, display_name: 'Lê Văn Tâm', gender: 1, generation: 3, birth_date: '1990-01-01' },
        { id: 14, clan_id: 14, display_name: 'Lê Thị Na', gender: 2, generation: 3, birth_date: '1995-02-02' },
    ],
    families: [{ id: 6, clan_id: 14, father_id: 7, mother_id: 12 }],
    children: [
        { id: 1, family_id: 4, person_id: 13, sort_order: 3 },
        { id: 2, family_id: 6, person_id: 14, sort_order: 1 },
    ],
    clan: { id: 14, clan_name: 'Họ Lê' },
};

test('Na có hai chị ruột ở thứ 1 và 2, Na thành thứ 3; dữ liệu gốc không đổi', () => {
    const before = JSON.stringify(le);
    const sisters = buildLeSisters(le, 414);
    assert.strictEqual(JSON.stringify(le), before, 'không sửa họ Lê gốc');
    assert.strictEqual(sisters.me, 14);
    assert.strictEqual(sisters.clanId, 414);
    assert.ok(sisters.people.every((row) => row.clan_id === 414));
    const order = sisters.children.filter((row) => row.family_id === 6).sort((a, b) => a.sort_order - b.sort_order).map((row) => row.person_id);
    assert.deepStrictEqual(order, [19, 20, 14]);
    const names = new Map(sisters.people.map((row) => [row.id, row]));
    assert.strictEqual(names.get(19).display_name, 'Lê Thị Lan');
    assert.strictEqual(names.get(20).first_name, 'Liên');
    assert.strictEqual(names.get(20).gender, 2);
    assert.strictEqual(sisters.children.find((row) => row.person_id === 13).sort_order, 3, 'anh chị em của Tâm giữ nguyên');
});
