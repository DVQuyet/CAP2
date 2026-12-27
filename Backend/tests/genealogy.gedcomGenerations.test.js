// Nhập GEDCOM: đời được tính theo quan hệ vừa nhập; không gắn thêm cha mẹ ruột thứ hai cho người đã có.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { previewGedcom } = require('../src/modules/genealogy/gedcomPreview.service');
const { commitGedcom } = require('../src/modules/genealogy/gedcomCommit.service');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');

// DB giả nhớ người, gia đình, con đã ghi để lần đọc sau trong cùng giao dịch thấy được.
function database(seed) {
    const data = { people: [], families: [], children: [], ...structuredClone(seed) };
    let id = 100;
    const fake = createMockDb((sql, params) => {
        if (/FROM accounts WHERE id/.test(sql)) return [[{ id: 1, role_id: 1, status: 'active' }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 100, account_limit: 10, plan_name: 'Free' }]];
        if (/COUNT\(/.test(sql)) return [[{ current_people: data.people.length, current_accounts: 0 }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 8 }]];
        if (/^INSERT INTO people SET/.test(sql)) { data.people.push({ id: ++id, generation: 1, ...params }); return [{ insertId: id }]; }
        if (/^INSERT INTO families/.test(sql)) {
            data.families.push({ id: ++id, clan_id: params[0], father_id: params[1], mother_id: params[2] });
            return [{ insertId: id }];
        }
        if (/^INSERT INTO children/.test(sql)) {
            for (let i = 0; i < params.length; i += 3) {
                data.children.push({ family_id: params[i], person_id: params[i + 1], sort_order: params[i + 2], child_type: 'biological', is_primary_lineage: 1 });
            }
            return [{}];
        }
        if (/^UPDATE people SET generation = CASE/.test(sql)) {
            const pairs = params.slice(0, (params.length / 3) * 2);
            for (let i = 0; i < pairs.length; i += 2) data.people.find((row) => row.id === pairs[i]).generation = pairs[i + 1];
            return [{}];
        }
        if (/^INSERT/.test(sql)) return [{ insertId: ++id }];
        if (/FROM people p/.test(sql)) return [structuredClone(data.people)];
        if (/FROM families/.test(sql)) return [structuredClone(data.families)];
        if (/FROM children c/.test(sql)) return [structuredClone(data.children)];
        return [[]];
    });
    return { fake, data };
}
async function run(file, decisions) {
    const { preview_hash } = await previewGedcom(file, 8);
    return commitGedcom(file, 8, 1, { preview_hash, idempotency_key: 'k', decisions: JSON.stringify(decisions || []) });
}
const person = (id, name, gender) => ({ id, display_name: name, gender });

test('ba đời trong tệp: con đời 2, cháu đời 3, dâu cùng đời với chồng', async () => {
    const file = Buffer.from(buildGedcom({
        people: [person(1, 'Đinh Văn Cụ', 1), person(2, 'Đinh Văn Cha', 1), person(3, 'Lê Thị Dâu', 2), person(4, 'Đinh Văn Cháu', 1)],
        families: [{ id: 1, father_id: 1 }, { id: 2, father_id: 2, mother_id: 3 }],
        children: [{ family_id: 1, person_id: 2 }, { family_id: 2, person_id: 4 }],
    }));
    const { data } = database({});
    await run(file);
    assert.deepEqual(Object.fromEntries(data.people.map((row) => [row.display_name, row.generation])),
        { 'Đinh Văn Cụ': 1, 'Đinh Văn Cha': 2, 'Lê Thị Dâu': 2, 'Đinh Văn Cháu': 3 });
});

test('gộp vào người đang ở đời 5: con mới là đời 6, người không liên quan giữ nguyên đời', async () => {
    const file = Buffer.from(buildGedcom({
        people: [person(1, 'Đinh Văn Năm', 1), person(2, 'Đinh Văn Con', 1)],
        families: [{ id: 1, father_id: 1 }], children: [{ family_id: 1, person_id: 2 }],
    }));
    const { data } = database({ people: [
        { id: 4, clan_id: 8, display_name: 'Đinh Văn Năm', gender: 1, generation: 5 },
        { id: 5, clan_id: 8, display_name: 'Người khác', gender: 1, generation: 9 },
    ] });
    await run(file, [{ importRef: '@I1@', action: 'merge', targetPersonId: 4 }]);
    assert.deepEqual(data.people.map((row) => row.generation), [5, 9, 6]);
});

test('người được gộp đã có cha mẹ ruột khác: chặn cả lần nhập, không ghi quan hệ', async () => {
    const file = Buffer.from(buildGedcom({
        people: [person(1, 'Trần Văn Lạ', 1), person(2, 'Đinh Văn Con', 1)],
        families: [{ id: 1, father_id: 1 }], children: [{ family_id: 1, person_id: 2 }],
    }));
    const { fake } = database({
        people: [{ id: 4, clan_id: 8, display_name: 'Đinh Văn Cha', gender: 1, generation: 1 },
            { id: 5, clan_id: 8, display_name: 'Đinh Văn Con', gender: 1, generation: 2 }],
        families: [{ id: 9, clan_id: 8, father_id: 4, mother_id: null }],
        children: [{ family_id: 9, person_id: 5, sort_order: 1, child_type: 'biological', is_primary_lineage: 1 }],
    });
    await assert.rejects(run(file, [{ importRef: '@I2@', action: 'merge', targetPersonId: 5 }]),
        (error) => error.problem?.code === 'INVALID_FAMILY' && error.status === 400);
    assert.equal(fake.find(/^INSERT INTO children/).length, 0);
    assert.equal(fake.find(/^ROLLBACK$/).length, 1);
});

test('Gộp mẹ vào người đang đứng vai trò cha của hộ một phụ huynh phải hoàn tác cả lần nhập', async () => {
    const file = Buffer.from(buildGedcom({
        people: [person(1, 'Đỗ Minh', null), person(2, 'Đỗ Tú', 2)],
        families: [{ id: 1, mother_id: 1 }], children: [{ family_id: 1, person_id: 2 }],
    }));
    const { fake } = database({
        people: [{ id: 4, clan_id: 8, display_name: 'Đỗ Minh', gender: null, generation: 1 }],
        families: [{ id: 9, clan_id: 8, father_id: 4, mother_id: null }],
    });
    await assert.rejects(run(file, [{ importRef: '@I1@', action: 'merge', targetPersonId: 4 }]),
        error => error.problem?.code === 'INVALID_FAMILY' && error.status === 400 && /@F1@/.test(error.message));
    assert.equal(fake.find(/^INSERT INTO children/).length, 0);
    assert.equal(fake.calls.at(-1).sql, 'ROLLBACK');
});

test('Hai hộ chung cặp cha mẹ không được tự gộp con và mất ngày kết hôn của hộ sau', async () => {
    const text = buildGedcom({
        people: [person(1, 'Đỗ An', 1), person(2, 'Lê Hà', 2), person(3, 'Đỗ Minh', 1), person(4, 'Đỗ Thu', 2)],
        families: [
            { id: 7, father_id: 1, mother_id: 2, marriage_date: '1985' },
            { id: 9, father_id: 1, mother_id: 2, marriage_date: '1997-11' },
        ],
        children: [{ family_id: 7, person_id: 3 }, { family_id: 9, person_id: 4 }],
    });
    const { fake } = database({});
    await assert.rejects(run(Buffer.from(text)), error => error.problem?.code === 'INVALID_FAMILY' &&
        error.problem.line === text.split('\r\n').indexOf('0 @F9@ FAM') + 1 &&
        /@F7@.*@F9@.*cặp cha mẹ/.test(error.message));
    assert.equal(fake.find(/^INSERT INTO children/).length, 0);
    assert.equal(fake.calls.at(-1).sql, 'ROLLBACK');
});
