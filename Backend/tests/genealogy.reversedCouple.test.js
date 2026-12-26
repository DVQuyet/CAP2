// Khóa uk_families_clan_spouse_pair coi (A, B) và (B, A) là một cặp, kể cả cặp chỉ có một phụ huynh.
// Bản nháp phải nhận ra cặp đảo vai, nếu không câu ghi vướng khóa và người dùng nhận lỗi 500.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');

const person = (id, gender = null) => ({ id, clan_id: 1, display_name: `Người ${id}`, gender, generation: 1 });
const people = [person(1), person(2), person(3), person(4), person(5, 1), person(6)];

// DB giả có khóa duy nhất như bảng thật.
function database({ families, children = [] }) {
    const rows = families.map((row) => ({ clan_id: 1, relationship_status: 'active', union_type: 'marriage', visibility: 'public', ...row }));
    const links = children.map((row) => ({ sort_order: 1, child_type: 'biological', is_primary_lineage: 1, ...row }));
    const check = () => {
        const keys = rows.map((row) => [row.father_id || 0, row.mother_id || 0].sort((a, b) => a - b).join('-'));
        if (new Set(keys).size !== keys.length) throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
    };
    const fake = createMockDb((sql, params) => {
        if (/FROM people p/.test(sql)) return [people.map((row) => ({ ...row }))];
        if (/FROM people WHERE id/.test(sql)) return [people.filter((row) => row.id === params[0])];
        if (/FROM children c/.test(sql)) return [links.map((row) => ({ ...row }))];
        if (/FROM \(SELECT \* FROM families WHERE id/.test(sql)) return [rows.filter((row) => row.id === params[0])];
        if (/^SELECT .* FROM families/.test(sql)) return [rows.map((row) => ({ ...row }))];
        if (/FROM clans/.test(sql)) return [[{ id: 1 }]];
        if (/^DELETE FROM families WHERE id/.test(sql)) {
            params.slice(0, -1).forEach((id) => rows.splice(rows.findIndex((row) => row.id === id), 1));
        }
        if (/^INSERT INTO families/.test(sql)) {
            rows.push({ id: 100 + rows.length, father_id: params[1], mother_id: params[2] });
            check();
            return [{ insertId: rows.at(-1).id }];
        }
        if (/^UPDATE families/.test(sql)) {
            const columns = [.../SET (.+) WHERE/.exec(sql)[1].matchAll(/(\w+) = \?/g)].map((match) => match[1]);
            const row = rows.find((item) => item.id === params.at(-2));
            columns.forEach((column, index) => { row[column] = params[index]; });
            check();
        }
        return [[]];
    });
    return { fake, rows };
}
const call = async (handler, body, params = {}) => {
    const res = mockRes();
    await handler({ params, body, query: {}, headers: {}, user: { id: 1, role_id: 1, role_name: 'admin' }, app: { locals: {} } }, res);
    return res;
};

test('tạo gia đình cho cặp đã có nhưng đảo vai: báo trùng, không phải lỗi 500', async () => {
    database({ families: [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: null, mother_id: 3 }] });
    for (const body of [{ father_id: 2, mother_id: 1 }, { father_id: 3 }]) {
        const res = await call(tree.createFamily, { clan_id: 1, ...body });
        assert.equal(res.statusCode, 400, JSON.stringify(res.body));
        assert.equal(res.body.code, 'DUPLICATE_SPOUSE_FAMILY');
    }
});

test('đổi cha mẹ của gia đình thành cặp đã có (đảo vai): báo trùng', async () => {
    database({ families: [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 2, mother_id: 3 }] });
    const res = await call(tree.updateFamily, { mother_id: 1 }, { familyId: '11' });
    assert.equal(res.statusCode, 400, JSON.stringify(res.body));
    assert.equal(res.body.code, 'DUPLICATE_SPOUSE_FAMILY');
});

test('gắn cha mẹ cho con khi cặp đã có gia đình đảo vai: dùng lại gia đình đó, theo vai vừa chọn', async () => {
    const { fake, rows } = database({ families: [{ id: 10, father_id: 1, mother_id: 2 }] });
    const res = await call(tree.linkRelations, { person_id: 4, parent_father_id: 2, parent_mother_id: 1 });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(fake.find(/^INSERT INTO families/).length, 0);
    assert.deepEqual(rows.map((row) => [row.id, row.father_id, row.mother_id]), [[10, 2, 1]]);
    assert.deepEqual(fake.find(/^INSERT INTO children/)[0].params.slice(0, 2), [10, 4]);
});

test('đảo vai trái giới tính vẫn bị chặn bằng thông báo rõ', async () => {
    database({ families: [{ id: 10, father_id: 5, mother_id: 6 }] });
    const res = await call(tree.linkRelations, { person_id: 4, parent_father_id: 6, parent_mother_id: 5 });
    assert.equal(res.statusCode, 400, JSON.stringify(res.body));
    assert.equal(res.body.code, 'MALE_AS_WIFE');
});

test('đổi vợ/chồng sang người đã có gia đình đảo vai với mình: gộp con, không vướng khóa', async () => {
    const { rows } = database({
        families: [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3, mother_id: 1 }],
        children: [{ family_id: 10, person_id: 4 }],
    });
    const res = await call(tree.linkRelations, { person_id: 1, family_id: 10, spouse_id: 3 });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.deepEqual(rows.map((row) => row.id), [11]);
});
