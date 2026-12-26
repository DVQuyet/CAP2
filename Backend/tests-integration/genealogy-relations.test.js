// Ghi quan hệ gia phả, sửa người, rà soát trên DB thật: các câu gom lô phải cho đúng trạng thái bảng.
const test = require('node:test');
const assert = require('assert');
const { db, createTempClan, createTempAccount, cleanupAll } = require('./helpers/fixtures');
const { callController, seedPeople } = require('./helpers/controller');
const tree = require('../src/modules/genealogy/tree.controller');
const audit = require('../src/modules/genealogy/genealogyAudit.controller');
const { RelationDraft, withRelationTransaction } = require('../src/modules/genealogy/relationCommand.service');

let clanId, otherClan, manager, P, foreign;

const familyOf = async (father, mother) => {
    const [[row]] = await db.query('SELECT * FROM families WHERE clan_id = ? AND father_id <=> ? AND mother_id <=> ?', [clanId, father, mother]);
    return row;
};
const childrenOf = async (familyId) => {
    const [rows] = await db.query(
        'SELECT person_id, sort_order, child_type, is_primary_lineage FROM children WHERE family_id = ? ORDER BY sort_order, id', [familyId]
    );
    return rows.map((row) => [row.person_id, row.sort_order, row.child_type, row.is_primary_lineage]);
};
const call = (handler, body, params) => callController(handler, { user: manager, body, params });
const ok = (result, status = 200) => assert.strictEqual(result.status, status, JSON.stringify(result.body));

test.before(async () => {
    clanId = await createTempClan('SOAT-CXBE-C');
    otherClan = await createTempClan('SOAT-CXBE-D');
    manager = { id: (await createTempAccount({ role: 'manager', clanId })).id, role_id: 2 };
    P = await seedPeople(db, clanId, [
        { name: 'ông', birth: '1900-01-01' }, { name: 'bà', gender: 2, birth: '1902-01-01' },
        { name: 'cha', birth: '1925-01-01', generation: 7 }, { name: 'mẹ', gender: 2, birth: '1927-01-01' },
        { name: 'mẹ hai', gender: 2, birth: '1929-01-01' }, { name: 'mẹ ba', gender: 2, birth: '1930-01-01' },
        { name: 'con1', birth: '1950-01-01' }, { name: 'con2', gender: 2, birth: '1952-01-01' }, { name: 'con3', birth: '1954-01-01' },
    ]);
    foreign = (await seedPeople(db, otherClan, [{ name: 'ngoài họ' }]))['ngoài họ'];
});
test.after(async () => {
    await cleanupAll();
    await db.end();
});

test('tạo gia đình, liên kết cha mẹ, thêm nhiều con một lần; đời được tính lại', async () => {
    ok(await call(tree.createFamily, { father_id: P['ông'], mother_id: P['bà'], marriage_date: '1920-05-06', relation_note: "it's ?" }), 201);
    const root = await familyOf(P['ông'], P['bà']);
    assert.strictEqual(root.relation_note, "it's ?");
    assert.strictEqual((await call(tree.createFamily, { father_id: P['ông'], mother_id: P['bà'] })).body.code, 'DUPLICATE_SPOUSE_FAMILY');
    assert.strictEqual((await call(tree.createFamily, { father_id: P['ông'], mother_id: foreign })).body.code, 'PERSON_NOT_IN_CLAN');
    ok(await call(tree.linkRelations, { person_id: P.cha, parent_father_id: P['ông'], parent_mother_id: P['bà'] }));
    ok(await call(tree.linkRelations, {
        person_id: P.cha, spouse_id: P['mẹ'], children_ids: [P.con1, P.con2, P.con3],
        child_types: { [P.con2]: 'adopted' }, child_orders: { [P.con3]: 7 },
    }));
    const family = await familyOf(P.cha, P['mẹ']);
    assert.deepStrictEqual(await childrenOf(family.id), [[P.con1, 1, 'biological', 1], [P.con2, 2, 'adopted', 1], [P.con3, 7, 'biological', 1]]);
    const [people] = await db.query('SELECT id, generation FROM people WHERE id IN (?)', [[P.cha, P.con1, P.con2, P.con3]]);
    assert.deepStrictEqual(Object.fromEntries(people.map((row) => [row.id, row.generation])), { [P.cha]: 2, [P.con1]: 3, [P.con2]: 3, [P.con3]: 3 });
});

test('một lần sửa vừa bỏ con, vừa đổi thứ tự và loại con, vừa đổi thông tin gia đình', async () => {
    const family = await familyOf(P.cha, P['mẹ']);
    ok(await call(tree.updateFamily, {
        children: [{ person_id: P.con3, sort_order: 1 }, { person_id: P.con1, sort_order: 2, child_type: 'heir' }],
        relationship_status: 'divorced', ended_at: '1960-01-02', wife_rank: 2,
    }, { familyId: String(family.id) }));
    assert.deepStrictEqual(await childrenOf(family.id), [[P.con3, 1, 'biological', 1], [P.con1, 2, 'heir', 1]]);
    const saved = await familyOf(P.cha, P['mẹ']);
    assert.deepStrictEqual([saved.relationship_status, saved.wife_rank, saved.union_type], ['divorced', 2, 'marriage']);
    ok(await call(tree.addFamilyChild, { person_id: P.con2, child_type: 'adopted' }, { familyId: String(family.id) }), 201);
    assert.strictEqual((await childrenOf(family.id)).length, 3);
});

test('gỡ vợ khi đã có gia đình một mình: gộp con sang và xóa gia đình cũ', async () => {
    const old = await familyOf(P.cha, P['mẹ']);
    ok(await call(tree.createFamily, { father_id: P.cha }), 201);
    ok(await call(tree.linkRelations, { person_id: P.cha, family_id: old.id, spouse_id: null }));
    assert.strictEqual(await familyOf(P.cha, P['mẹ']), undefined);
    assert.deepStrictEqual(await childrenOf(old.id), []);
    const single = await familyOf(P.cha, null);
    assert.deepStrictEqual((await childrenOf(single.id)).map(([id]) => id).sort(), [P.con1, P.con2, P.con3].sort());
});

// uk_families_clan_spouse_pair: gia đình cũ phải nhả cặp cha mẹ trước khi gia đình khác (mới hoặc cũ) nhận cặp đó.
test('chuyển cặp cha mẹ giữa các gia đình trong cùng một lần ghi không vướng khóa duy nhất', async () => {
    const father = P['ông'];
    const [f1, f2] = [P['mẹ'], P['mẹ hai']];
    ok(await call(tree.createFamily, { father_id: father, mother_id: f1 }), 201);
    ok(await call(tree.createFamily, { father_id: father, mother_id: f2 }), 201);
    await withRelationTransaction(null, async (connection) => {
        const draft = await RelationDraft.load(connection, clanId);
        const families = draft.rows.families;
        const by = (mother) => families.find((row) => row.father_id === father && row.mother_id === mother);
        const [root, a, b] = [by(P['bà']), by(f1), by(f2)];
        root.wife_rank = 5; root.mother_id = P['mẹ ba']; // cùng nhóm cột với b
        a.mother_id = P['bà']; // nhận cặp root vừa nhả
        b.wife_rank = 6; b.mother_id = f1; // nhận cặp a vừa nhả
        draft.createFamilyRow(father, f2); // gia đình mới nhận cặp b vừa nhả
        draft.rows.families = [root, a, b, ...families.filter((row) => ![root, a, b].includes(row))];
        await draft.commit();
    });
    const [rows] = await db.query('SELECT mother_id, wife_rank FROM families WHERE clan_id = ? AND father_id = ?', [clanId, father]);
    assert.deepStrictEqual(
        Object.fromEntries(rows.map((row) => [row.mother_id, row.wife_rank])),
        { [P['mẹ ba']]: 5, [P['bà']]: null, [f1]: 6, [f2]: null }
    );
});

test('quan hệ cần xác nhận: ghi đủ dòng lưu vết, rà soát đánh dấu đã xác nhận đúng dòng họ', async () => {
    const people = await seedPeople(db, clanId, [{ name: 'chồng' }, { name: 'vợ cả', gender: 2 }, { name: 'vợ lẽ', gender: 2 }]);
    const [husband, first, second] = [people['chồng'], people['vợ cả'], people['vợ lẽ']];
    ok(await call(tree.linkRelations, { person_id: husband, spouse_id: first }));
    const marriage = { person_id: husband, spouse_id: second, union_type: 'concubine' };
    assert.strictEqual((await call(tree.linkRelations, marriage)).status, 409);
    ok(await call(tree.linkRelations, { ...marriage, forceSaveHistoricalRelation: true, historicalOverrideReason: 'gia phả giấy', override_source_type: 'oral' }));
    const [saved] = await db.query('SELECT * FROM genealogy_relation_overrides WHERE clan_id = ? ORDER BY id', [clanId]);
    assert.ok(saved.length >= 2, 'phải có nhiều dòng để thử INSERT gom');
    const family = await familyOf(husband, second);
    assert.deepStrictEqual([family.visibility, family.wife_rank], ['managers', 2]);
    for (const row of saved) {
        assert.deepStrictEqual([row.account_id, row.action, row.reason, row.source_type], [manager.id, 'link_relations', 'gia phả giấy', 'oral']);
    }
    assert.ok(saved.some((row) => row.family_id === family.id));

    const report = await callController(audit.auditFamilyTree, { user: manager });
    ok(report);
    assert.strictEqual(report.body.issues.filter((issue) => issue.confirmed).length, saved.length);
    await db.query('UPDATE genealogy_relation_overrides SET clan_id = ? WHERE clan_id = ?', [otherClan, clanId]);
    const without = await callController(audit.auditFamilyTree, { user: manager });
    assert.strictEqual(without.body.issues.filter((issue) => issue.confirmed).length, 0, 'xác nhận của họ khác không được tính');
    await db.query('UPDATE genealogy_relation_overrides SET clan_id = ? WHERE clan_id = ?', [clanId, otherClan]);

    const list = await callController(audit.listRelationOverrides, { user: manager, query: { limit: '1' } });
    assert.strictEqual(list.body.overrides.length, 1);
    assert.ok(Array.isArray(list.body.overrides[0].person_ids));
});

test('tạo và sửa người: quan hệ bị chặn thì không để lại người; sửa một trường giữ nguyên các trường khác', async () => {
    const created = await call(tree.createPerson, {
        display_name: 'cháu', gender: 1, birth_date: '1980-03-04', birth_date_precision: 'year', death_anniversary_lunar: '3-9',
        phone: '0900', avatar_url: 'http://a/b.png', relation: { type: 'child', source_person_id: P.con3, sort_order: 4 },
    });
    ok(created, 201);
    const id = created.body.person_id;
    const read = async () => (await db.query('SELECT * FROM people WHERE id = ?', [id]))[0][0];
    const before = await read();
    assert.deepStrictEqual([before.generation, before.death_anniversary_lunar, before.birth_date_precision], [4, '03-09', 'year']);

    const blocked = await call(tree.createPerson, { display_name: 'không được tạo', birth_date: '1800-01-01', parent_father_id: P.cha });
    assert.strictEqual(blocked.status, 400);
    const [ghosts] = await db.query("SELECT id FROM people WHERE clan_id = ? AND display_name = 'không được tạo'", [clanId]);
    assert.strictEqual(ghosts.length, 0);

    ok(await call(tree.updateTreePerson, { note: ' mới ' }, { id: String(id) }));
    const after = await read();
    const blank = ['middle_name', 'surname', 'first_name', 'hometown', 'address', 'email', 'zalo', 'facebook', 'bio'];
    for (const key of Object.keys(before)) {
        if (key === 'note') assert.strictEqual(after.note, 'mới');
        else assert.deepStrictEqual(after[key] ?? '', before[key] ?? '', key);
    }
    assert.ok(blank.every((key) => !after[key]));
});

test('sửa đời hàng loạt chỉ ghi người lệch đời', async () => {
    await db.query('UPDATE people SET generation = 9 WHERE id IN (?)', [[P.cha, P.con3]]);
    const result = await callController(audit.recomputeGenerations, { user: manager });
    ok(result);
    const [rows] = await db.query('SELECT id, generation FROM people WHERE id IN (?)', [[P.cha, P.con3]]);
    const expected = Object.fromEntries(result.body.generation_changes.map((change) => [change.person_id, change.to]));
    for (const row of rows) assert.strictEqual(row.generation, expected[row.id]);
    assert.strictEqual((await callController(audit.recomputeGenerations, { user: manager })).body.generation_changes.length, 0);
});
