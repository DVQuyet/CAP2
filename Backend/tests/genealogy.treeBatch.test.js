const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');
const { RelationDraft } = require('../src/modules/genealogy/relationCommand.service');
const { confirmedKeys } = require('../src/modules/genealogy/genealogyAudit.repository');
const { writeFamilies } = require('../src/modules/genealogy/gedcomFamilies.service');

function layoutFixture(body, missing, foreign) {
    const events = [];
    const io = { to: room => ({ emit: (event, data) => events.push({ room, event, data }) }) };
    const req = { body, user: { id: 77, role_id: 2 }, app: { locals: { io } } };
    const fake = createMockDb((sql, params) => {
        if (sql.includes('FROM accounts a')) return [[{ clan_id: 8 }]];
        if (sql.includes('FROM people WHERE id')) {
            const ids = [params[0]].flat().filter(id => id !== missing);
            return [ids.map(id => ({ id, clan_id: id === foreign ? 9 : 8 }))];
        }
        if (sql.startsWith('SELECT line_routes')) {
            return [[{ line_routes: '{"a":{"old":1}}', card_sizes: '{"5":12}' }]];
        }
    });
    return { fake, req, events, res: mockRes() };
}

test('Bố cục đầy đủ bỏ qua người ngoài họ, đếm cả lần lặp và ghi tọa độ cuối', async () => {
    const people = [
        { id: 1, tree_x: 42 }, { id: 3 }, { id: 4 },
        { person_id: 1, tree_x: 5, display_order: 7 }, { id: 2, tree_y: 6 },
    ];
    const { fake, req, res, events } = layoutFixture({ people }, 3, 4);
    await tree.saveTreeLayout(req, res);
    const { revision, previous_revision } = events[0].data;
    assert.deepEqual(res.body, { success: true, updated: 3, layout_saved: false, revision, previous_revision });
    assert.equal(fake.find(/FROM accounts a/).length, 1);
    assert.equal(fake.find(/FROM people WHERE id/).length, 1);
    const writes = fake.find(/^UPDATE people/);
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].params, [1, 5, 2, 0, 1, 0, 2, 6, 1, 7, 2, 0, 8, [1, 2]]);
    assert.equal(events[0].data.layout.nodes.length, 5);
});

test('Bố cục đầy đủ gửi gọn 1.001 người: ghi trong một giao dịch, thay hẳn đường nối, giữ cỡ thẻ không gửi', async () => {
    const positions = Array.from({ length: 1001 }, (_, i) => ({ id: i + 1, tree_x: i, tree_y: 5, display_order: i }));
    const { fake, req, res, events } = layoutFixture({ positions, line_routes: { b: { baseY: 3 } }, tree_style: { theme: 'x' } });
    await tree.saveTreeLayout(req, res);
    const { revision, previous_revision } = events[0].data;
    assert.deepEqual(res.body, { success: true, updated: 1001, layout_saved: true, revision, previous_revision });
    assert.equal(fake.find(/^UPDATE people/).length, 3);
    const [write] = fake.find(/^INSERT INTO tree_layout_settings/);
    assert.deepEqual(JSON.parse(write.params[1]), { b: { baseY: 3 } });
    assert.deepEqual(JSON.parse(write.params[2]), { 5: 12 });
    const order = fake.calls.map(call => call.sql.split(' ', 2).join(' ')).filter(sql => /^(BEGIN|COMMIT|UPDATE)/.test(sql));
    assert.deepEqual(order, ['BEGIN', 'UPDATE people', 'UPDATE people', 'UPDATE people', 'UPDATE clans', 'COMMIT']);
});

test('Bố cục đầy đủ: một lô ghi lỗi thì hoàn tác hết và không báo cho người khác', async () => {
    const positions = Array.from({ length: 900 }, (_, i) => ({ id: i + 1, tree_x: i, tree_y: 5 }));
    const { fake, req, res, events } = layoutFixture({ positions, card_sizes: { 1: { width: 200 } } });
    const db = require('../src/config/db');
    const connect = db.getConnection;
    let writes = 0;
    db.getConnection = async () => {
        const connection = await connect();
        return {
            ...connection,
            query: async (sql, params) => {
                if (/^UPDATE people/.test(sql.trim()) && ++writes === 2) throw new Error('mất kết nối');
                return connection.query(sql, params);
            },
        };
    };
    const logError = console.error;
    console.error = () => {};
    try { await tree.saveTreeLayout(req, res); } finally { console.error = logError; }
    assert.equal(res.statusCode, 500);
    assert.equal(fake.find(/^ROLLBACK/).length, 1);
    assert.equal(fake.find(/^COMMIT|INSERT INTO tree_layout_settings/).length, 0);
    assert.deepEqual(events, []);
});

test('Lưu batch 401 người chia hai lô, không sửa display_order, hợp nhất cài đặt đã khóa', async () => {
    const nodes = Array.from({ length: 401 }, (_, i) => ({ id: i + 1, tree_x: i }));
    nodes.push({ id: 1, tree_x: 12 });
    const { fake, req, res, events } = layoutFixture({
        nodes, lineRoutes: { a: { b: 2 } }, cardSizes: { 7: 1 }, clientLayoutId: 'abc',
    });
    await tree.saveTreeLayoutBatch(req, res);
    assert.equal(res.body.updated, 401);
    assert.equal(res.body.layout.nodes[0].tree_x, 12);
    assert.equal(fake.find(/FROM people WHERE id.*FOR UPDATE/).length, 2);
    assert.equal(fake.find(/^UPDATE people/).length, 2);
    assert.equal(fake.find(/^UPDATE people.*display_order/).length, 0);
    const [write] = fake.find(/^INSERT INTO tree_layout_settings/);
    assert.deepEqual(JSON.parse(write.params[1]), { a: { old: 1, b: 2 } });
    assert.deepEqual(JSON.parse(write.params[2]), { 5: 12, 7: 1 });
    assert.equal(fake.find(/^COMMIT/).length, 1);
    assert.equal(events[0].data.client_layout_id, 'abc');
});

test('Batch kiểm tra đúng thứ tự đầu vào, hoàn tác và không phát sự kiện khi lỗi', async () => {
    for (const [ids, status] of [[[1, 2, 3], 403], [[1, 3, 2], 404]]) {
        const { fake, req, res, events } = layoutFixture({ nodes: ids.map(id => ({ id })) }, 3, 2);
        await tree.saveTreeLayoutBatch(req, res);
        assert.equal(res.statusCode, status);
        assert.equal(fake.find(/^ROLLBACK/).length, 1);
        assert.equal(fake.find(/^COMMIT|^UPDATE people/).length, 0);
        assert.deepEqual(events, []);
    }
});

test('Ghi thay đổi quan hệ theo lô, không ghi lại liên kết không đổi', async () => {
    const calls = [];
    const connection = { query: async (sql, params) => { calls.push({ sql, params }); return [{}]; } };
    const children = [1, 2, 3, 4, 5].map(person_id => ({
        family_id: 10, person_id, sort_order: 0, child_type: 'biological', is_primary_lineage: 1,
    }));
    const draft = new RelationDraft({ connection, clanId: 8, policy: {}, rows: { people: [], families: [], children } });
    draft.rows.children.splice(0, 2);
    draft.rows.children[0].sort_order = 3;
    draft.rows.children[1].sort_order = 4;
    draft.rows.children.push({ family_id: 10, person_id: 6 }, { family_id: 10, person_id: 7 });
    await draft.commit();
    assert.equal(calls.length, 3);
    assert.deepEqual(calls[0].params, [10, 1, 10, 2]);
    assert.deepEqual(calls[1].params, [10, 6, 0, 'biological', 0, 10, 7, 0, 'biological', 0]);
    assert.deepEqual(calls[2].params.slice(-4), [10, 3, 10, 4]);
    for (const { sql, params } of calls) assert.equal(sql.split('?').length - 1, params.length);
});

test('Chỉ tra khóa lỗi cần xác nhận và giới hạn từng lô', async () => {
    const fake = createMockDb((sql, params) => [params[1].map(issue_key => ({ issue_key }))]);
    assert.equal((await confirmedKeys(8, [])).size, 0);
    const keys = Array.from({ length: 401 }, (_, i) => 'key' + i);
    const found = await confirmedKeys(8, [...keys, keys[0]]);
    assert.equal(found.size, 401);
    assert.deepEqual(fake.calls.map(call => call.params[2]), [400, 1]);
});

test('GEDCOM ghi nhiều con bằng một lệnh, bỏ liên kết trùng', async () => {
    const calls = [];
    const connection = { query: async (sql, params) => calls.push({ sql, params }) };
    const snapshot = { families: [{ id: 9, father_id: 1 }], children: [] };
    const ids = new Map([['P', 1], ['A', 2], ['B', 3]]);
    const result = { created: { children: 0, families: 0 } };
    await writeFamilies(connection, 8, [{ husbandRef: 'P', children: ['A', 'A', 'B'] }], ids, snapshot, result);
    assert.equal(result.created.children, 2);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].params, [9, 2, 1, 9, 3, 2]);
});

test('Thao tác tạo người giữ mặc định cũ, ngày âm và phản hồi 201', async () => {
    const mock = createMockDb(sql => {
        if (sql.startsWith('INSERT INTO people')) return [{ insertId: 88 }];
        return [[{ id: 8, clan_id: 8, status: 'free', person_limit: 200, current_people: 1 }]];
    });
    const res = mockRes();
    const events = [];
    const io = { to: () => ({ emit: (event, data) => events.push(data) }) };
    await tree.createPerson({
        user: { id: 10, role_id: 2 }, app: { locals: { io } },
        body: { first_name: ' An ', surname: 'Lê', death_anniversary_lunar: '1-3', is_living: null },
    }, res);
    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body, {
        success: true, message: 'Đã tạo người còn sống trong gia phả',
        person_id: 88, account_id: null, notices: [], generation_changes: [],
    });
    const [write] = mock.find(/^INSERT INTO people/);
    const fields = write.sql.match(/people \(([^)]+)\)/)[1].split(', ');
    const profile = Object.fromEntries(fields.map((key, i) => [key, write.params[i]]));
    assert.equal(profile.first_name, 'An');
    assert.equal(profile.is_living, 1);
    assert.equal(profile.death_anniversary_lunar, '01-03');
    assert.equal(profile.clan_id, 8);
    assert.equal(mock.calls.at(-1).sql, 'COMMIT');
    assert.equal(events[0].person_id, 88);
});

test('Tạo người từ bản nháp AI báo đúng tình trạng chưa rõ hoặc đã mất', async () => {
    const io = { to: () => ({ emit() {} }) };
    for (const [status, stored, message] of [
        ['unknown', null, 'Đã tạo người trong gia phả. Chưa rõ tình trạng sống.'],
        [0, 0, 'Đã tạo người đã mất trong gia phả'],
    ]) {
        const mock = createMockDb(sql => {
            if (sql.startsWith('INSERT INTO people')) return [{ insertId: 88 }];
            return [[{ id: 8, clan_id: 8, status: 'free', person_limit: 200, current_people: 1 }]];
        });
        const res = mockRes();
        await tree.createPerson({
            user: { id: 10, role_id: 2 },
            app: { locals: { io } },
            body: { first_name: 'An', surname: 'Lê', is_living: status },
        }, res);
        assert.equal(res.statusCode, 201);
        const [write] = mock.find(/^INSERT INTO people/);
        const fields = write.sql.match(/people \(([^)]+)\)/)[1].split(', ');
        assert.equal(write.params[fields.indexOf('is_living')], stored);
        assert.equal(res.body.message, message);
    }
});

test('Cập nhật chỉ đổi trường yêu cầu, giữ trường hồ sơ mở rộng trong JSON', async () => {
    const person = {
        id: 12, clan_id: 8, first_name: 'An', display_name: 'An', gender: 1,
        is_living: 1, generation: 1, phone: '123', birth_date: '1980-02-01', death_date: null,
    };
    const fake = createMockDb(sql => {
        if (sql.startsWith('SELECT p.*')) return [[{ ...person, account_id: 9, extra: 'x' }]];
        if (/FROM people (WHERE id|p LEFT JOIN)/.test(sql)) return [[{ ...person }]];
    });
    const res = mockRes();
    const io = { to: () => ({ emit() {} }) };
    await tree.updateTreePerson({
        user: { id: 10, role_id: 1 }, app: { locals: { io } }, params: { id: '12' }, body: { note: ' mới ' },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.person.extra, 'x');
    assert.equal(res.body.person.account_id, 9);
    assert.equal(res.body.person.birth_date, '1980-02-01');
    const [write] = fake.find(/^UPDATE people SET clan_id/);
    const keys = [...write.sql.matchAll(/(\w+) = \?/g)].map(match => match[1]);
    assert.equal(write.params[keys.indexOf('phone')], '123');
    assert.equal(write.params[keys.indexOf('note')], 'mới');
    assert.equal(write.params.at(-1), 12);
    assert.equal(fake.find(/^COMMIT/).length, 1);
});

test('Gộp GEDCOM gom theo cột, giới hạn cùng dòng họ và không ghi cột khác', async () => {
    const { updatePeople } = require('../src/modules/genealogy/gedcomMerge.repository');
    const calls = [];
    const connection = { query: async (sql, params) => calls.push({ sql, params }) };
    await updatePeople(connection, 4, new Map([[12, { bio: 'A' }], [13, { bio: 'B' }], [14, { surname: 'Lê' }]]));
    assert.equal(calls.length, 2);
    assert.match(calls[0].sql, /^UPDATE people SET bio = CASE/);
    assert.deepEqual(calls[0].params, [4, 12, 'A', 4, 13, 'B', 4, 12, 4, 13]);
    assert.deepEqual(calls[1].params, [{ surname: 'Lê' }, 4, 14]);
});

// Bất biến do khóa duy nhất uk_families_clan_spouse_pair; bản chạy trên DB thật ở tests-integration/genealogy-relations.test.js.
test('Ghi gia đình đúng thứ tự bản nháp: cặp cha mẹ cũ được nhả trước khi gia đình khác nhận', async () => {
    const calls = [];
    const connection = { query: async (sql, params) => { calls.push([sql.split(' ')[0], params.at(-2)]); return [{ insertId: 99 }]; } };
    const family = (id, mother_id) => ({ id, father_id: 1, mother_id, wife_rank: null });
    const families = [family(10, 2), family(11, 3), family(12, 4)];
    const draft = new RelationDraft({ connection, clanId: 8, policy: {}, rows: { people: [], families, children: [] } });
    const [a, b, c] = draft.rows.families;
    Object.assign(a, { mother_id: 5, wife_rank: 1 });
    b.mother_id = 2;
    Object.assign(c, { mother_id: 3, wife_rank: 2 });
    draft.createFamilyRow(1, 4);
    await draft.commit();
    assert.deepEqual(calls.map(([verb]) => verb), ['UPDATE', 'UPDATE', 'UPDATE', 'INSERT']);
    assert.deepEqual(calls.slice(0, 3).map(([, id]) => id), [10, 11, 12]);
});
