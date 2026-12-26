// Cây có vòng hôn nhân/vòng tổ tiên (dữ liệu cũ): đời tính ra phải như nhau dù DB trả hàng theo thứ tự nào.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const audit = require('../src/modules/genealogy/genealogyAudit.controller');
const { loadClanTreeForAdmin } = require('../src/modules/member/memberTree.service');

const person = (id, gender, generation = 1) => ({ id, clan_id: 1, display_name: `Người ${id}`, gender, generation });
// 1 → 2 → 3 → 1 là vòng tổ tiên; 4 là vợ của 1 và cũng là vợ của 5 (hai gia đình).
const people = [person(1, 1), person(2, 1, 4), person(3, 1, 9), person(4, 2), person(5, 1, 3), person(6, 1)];
const families = [
    { id: 10, clan_id: 1, father_id: 1, mother_id: 4 }, { id: 11, clan_id: 1, father_id: 2, mother_id: null },
    { id: 12, clan_id: 1, father_id: 3, mother_id: null }, { id: 13, clan_id: 1, father_id: 5, mother_id: 4 },
];
const child = (family_id, person_id) => ({ family_id, person_id, sort_order: 1, child_type: 'biological', is_primary_lineage: 1 });
const children = [child(10, 2), child(11, 3), child(12, 1), child(13, 6)];

const byColumns = (columns) => (a, b) => {
    for (const column of columns) if (a[column] !== b[column]) return a[column] < b[column] ? -1 : 1;
    return 0;
};
// Trả hàng theo ORDER BY của chính câu lệnh; không có thì theo thứ tự "vật lý" truyền vào.
const ordered = (sql, rows) => {
    const clause = /ORDER BY (.+)$/.exec(sql)?.[1];
    if (!clause) return rows;
    return [...rows].sort(byColumns(clause.split(',').map((part) => part.trim().split(' ')[0].split('.').pop())));
};
const database = (shuffle) => createMockDb((sql) => {
    if (/FROM clans/.test(sql)) return [[{ id: 1, clan_name: 'Họ thử' }]];
    if (/FROM families f/.test(sql) || /FROM children c/.test(sql)) return [children];
    if (/FROM families/.test(sql)) return [ordered(sql, shuffle(families))];
    if (/FROM people p/.test(sql)) return [ordered(sql, shuffle(people))];
    return [[]];
});

const asIs = (rows) => rows.map((row) => ({ ...row }));
const orders = [asIs, (rows) => asIs(rows).reverse(), (rows) => [...asIs(rows).slice(2), ...asIs(rows).slice(0, 2)]];

async function run(handler, shuffle) {
    database(shuffle);
    const res = mockRes();
    await handler({ params: {}, query: { clan_id: '1' }, body: {}, user: { id: 1, role_id: 1 } }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    return res.body.generation_changes;
}

for (const [name, handler] of [['sửa đời toàn cây', audit.recomputeGenerations], ['kiểm tra cây', audit.auditFamilyTree]]) {
    test(`${name}: kết quả không phụ thuộc thứ tự hàng DB trả về`, async () => {
        const results = [];
        for (const shuffle of orders) results.push(await run(handler, shuffle));
        assert.ok(results[0].length > 0, 'dữ liệu thử phải có người lệch đời');
        for (const changes of results) assert.deepEqual(changes, results[0]);
    });
}

test('mở cây: người trùng đời, trùng tên vẫn theo thứ tự cố định', async () => {
    const lists = [];
    for (const shuffle of orders) {
        database((rows) => shuffle(rows).map((row) => ({ ...row, generation: 1, display_order: 0, surname: 'Đinh', first_name: 'An' })));
        lists.push((await loadClanTreeForAdmin(1)).treeMembers.map((row) => row.id));
    }
    for (const list of lists) assert.deepEqual(list, [1, 2, 3, 4, 5, 6]);
});
