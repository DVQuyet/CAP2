// Nhập GEDCOM trên DB thật. Bảng gedcom_imports được tạo TẠM trong phiên (che bảng thật nếu có), nên pool chỉ dùng một kết nối.
process.env.DB_CONNECTION_LIMIT = '1';
const test = require('node:test');
const assert = require('assert');
const { db, createTempClan, createTempAccount, cleanupAll } = require('./helpers/fixtures');
const { callController, seedPeople } = require('./helpers/controller');
const gedcom = require('../src/modules/genealogy/gedcomPreview.controller');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');

let clanId, manager;

const upload = (handler, buffer, body = {}) => callController(handler, {
    user: manager, body, file: { originalname: 'nhap.ged', buffer },
});
const byName = async () => {
    const [rows] = await db.query('SELECT *, CAST(birth_date AS CHAR) AS birth_text FROM people WHERE clan_id = ?', [clanId]);
    return Object.fromEntries(rows.map((row) => [row.display_name, row]));
};

test.before(async () => {
    clanId = await createTempClan('SOAT-CXBE-G');
    manager = { id: (await createTempAccount({ role: 'manager', clanId })).id, role_id: 2 };
    await db.query(`CREATE TEMPORARY TABLE gedcom_imports (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, clan_id INT NOT NULL, user_id INT NOT NULL,
        idempotency_key VARBINARY(256) NOT NULL, file_sha256 CHAR(64) NOT NULL, result_json JSON NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY uk_gedcom_clan_key (clan_id, idempotency_key))`);
});
test.after(async () => {
    await cleanupAll();
    await db.end();
});

test('nhập mới và gộp hồ sơ: điền đúng ô trống của từng người, không ghi đè, thêm mọi con, phát lại không ghi thêm', async () => {
    const P = await seedPeople(db, clanId, [
        { name: 'Đinh Văn Một', birth: '1950-01-01' }, { name: 'Đinh Văn Hai' }, { name: 'Đinh Văn Ba', gender: null },
        { name: 'Đinh Văn Tư' },
    ]);
    await db.query("UPDATE people SET bio = 'giữ nguyên' WHERE id = ?", [P['Đinh Văn Ba']]);
    const kids = Array.from({ length: 6 }, (_, i) => ({ id: 20 + i, display_name: `Trẻ thứ ${i}`, gender: 2 }));
    const buffer = Buffer.from(buildGedcom({
        people: [
            { id: 1, display_name: 'Đinh Văn Một', gender: 1, bio: "tiểu sử 'một' ?" },
            { id: 2, display_name: 'Đinh Văn Hai', gender: 1, birth_date: '1975-02-03', birth_date_precision: 'exact', bio: 'tiểu sử hai' },
            { id: 3, display_name: 'Đinh Văn Ba', gender: 1, birth_date: '1977-04-05', birth_date_precision: 'exact', bio: 'tiểu sử ba' },
            { id: 4, display_name: 'Đinh Văn Tư', gender: 1, birth_date: '1979-06-07', birth_date_precision: 'exact', bio: 'tiểu sử tư' },
            ...kids,
        ],
        families: [{ id: 1, father_id: 1 }],
        children: [2, 3, ...kids.map((kid) => kid.id)].map((person_id) => ({ family_id: 1, person_id })),
    }));
    const preview = await upload(gedcom.preview, buffer);
    assert.strictEqual(preview.status, 200, JSON.stringify(preview.body));
    const decisions = preview.body.people.map((person) => (P[person.display_name]
        ? { importRef: person.importRef, action: 'merge', targetPersonId: P[person.display_name] }
        : { importRef: person.importRef, action: 'create' }));
    const body = { preview_hash: preview.body.preview_hash, idempotency_key: 'soat-1', decisions: JSON.stringify(decisions) };
    const result = await upload(gedcom.commit, buffer, body);
    assert.strictEqual(result.status, 200, JSON.stringify(result.body));
    assert.deepStrictEqual([result.body.created, result.body.merged], [{ people: 6, families: 1, children: 8 }, 4]);

    const people = await byName();
    const show = (name) => [people[name].bio, people[name].birth_text, people[name].gender];
    assert.deepStrictEqual(show('Đinh Văn Một'), ["tiểu sử 'một' ?", '1950-01-01', 1]);
    assert.deepStrictEqual(show('Đinh Văn Hai'), ['tiểu sử hai', '1975-02-03', 1]);
    assert.deepStrictEqual(show('Đinh Văn Ba'), ['giữ nguyên', '1977-04-05', 1]);
    assert.deepStrictEqual(show('Đinh Văn Tư'), ['tiểu sử tư', '1979-06-07', 1]);

    const [links] = await db.query('SELECT c.person_id FROM children c JOIN families f ON f.id = c.family_id WHERE f.clan_id = ?', [clanId]);
    const names = ['Đinh Văn Hai', 'Đinh Văn Ba', ...kids.map((kid) => kid.display_name)];
    assert.deepStrictEqual(links.map((row) => row.person_id).sort(), names.map((name) => people[name].id).sort());

    const again = await upload(gedcom.commit, buffer, body);
    assert.deepStrictEqual(again.body, { ...result.body, replayed: true });
    assert.deepStrictEqual(again.events, []);
    assert.strictEqual(Object.keys(await byName()).length, Object.keys(people).length);
});
