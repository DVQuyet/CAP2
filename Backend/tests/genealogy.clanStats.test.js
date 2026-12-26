// GET /api/member/clan-stats: đúng dòng họ, đúng người được thấy theo vai trò, không lộ thông tin cá nhân.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { clearNamespace } = require('../src/platform/cache');
const { showClanStats } = require('../src/modules/genealogy/clanStats.controller');

const SECRET = { display_name: 'Trần Bí Mật', phone: '0905123456', email: 'kin@example.test', address: '12 Lê Lợi' };
const row = (id, extra) => ({ id, gender: 1, generation: 1, is_living: 1, hometown: 'Quảng Nam', ...SECRET, ...extra });
const PEOPLE = {
    1: [row(1), row(1), row(2, { gender: 2 }), row(3, { gender: 2 }), row(4, { generation: 2, status: 'pending' }), row(5, { archived: true })],
    2: [row(21)],
};
// Người 3 chỉ có mặt trên cây qua hôn nhân mà quản lý đặt "chỉ quản lý thấy".
const FAMILIES = [{ id: 10, father_id: 1, mother_id: 2, visibility: 'public' }, { id: 11, father_id: 1, mother_id: 3, visibility: 'managers' }];
const OWN_CLAN = { 100: null, 200: 1, 300: 1, 400: 2, 500: null };

const setup = ({ families = FAMILIES } = {}) => {
    clearNamespace('genealogy.clanStats');
    return createMockDb((sql, params) => {
        if (/FROM accounts a LEFT JOIN people p/.test(sql)) return [[{ clan_id: OWN_CLAN[params[0]] }]];
        if (/SELECT clan_name FROM clans/.test(sql)) return [[{ clan_name: `Họ ${params[0]}` }]];
        if (/SELECT id FROM clans WHERE id/.test(sql)) return [PEOPLE[params[0]] ? [{ id: params[0] }] : []];
        if (/SELECT id FROM clans ORDER BY/.test(sql)) return [[{ id: 1 }]];
        if (/FROM families f INNER JOIN children/.test(sql)) return [[]];
        if (/FROM families WHERE clan_id/.test(sql)) return [families];
        if (/FROM people p LEFT JOIN accounts a/.test(sql)) {
            // DB giả chỉ bỏ người khi câu SQL thật sự có điều kiện lọc tương ứng.
            const dropsArchived = /LEFT JOIN archived_members am/.test(sql) && /am\.id IS NULL/.test(sql);
            const dropsPending = /a\.id IS NULL OR a\.status = 'active'/.test(sql);
            return [PEOPLE[params[0]].filter((p) => !(dropsArchived && p.archived) && !(dropsPending && p.status === 'pending'))];
        }
        return [[]];
    });
};
const ask = async (id, roleId, query = {}) => {
    const res = mockRes();
    await showClanStats({ user: { id, role_id: roleId }, query }, res);
    return res;
};
const ADMIN = 1;
const MANAGER = 2;
const MEMBER = 3;

test('quản lý: bỏ người chờ duyệt, người lưu trữ, không đếm đôi người có hai tài khoản', async () => {
    setup();
    const { body } = await ask(200, MANAGER);
    assert.deepStrictEqual(body.clan, { id: 1, name: 'Họ 1' });
    assert.strictEqual(body.stats.summary.total, 3);
    assert.strictEqual(body.can_edit, true);
});

test('thành viên thường: không tính người bị ẩn qua quan hệ nhạy cảm, và cache không lẫn với quản lý', async () => {
    setup();
    assert.strictEqual((await ask(200, MANAGER)).body.stats.summary.female, 2);
    const { body } = await ask(300, MEMBER);
    assert.strictEqual(body.stats.summary.total, 2);
    assert.strictEqual(body.stats.summary.female, 1);
    assert.strictEqual(body.can_edit, false);
    assert.strictEqual((await ask(200, MANAGER)).body.stats.summary.total, 3);
});

test('chỉ admin chọn được dòng họ; clan_id của vai trò khác bị bỏ qua', async () => {
    setup();
    assert.strictEqual((await ask(300, MEMBER, { clan_id: '2' })).body.clan.id, 1);
    assert.strictEqual((await ask(200, MANAGER, { clan_id: '2' })).body.clan.id, 1);
    assert.strictEqual((await ask(400, MANAGER)).body.clan.id, 2);
    assert.strictEqual((await ask(100, ADMIN, { clan_id: '2' })).body.clan.id, 2);
    assert.strictEqual((await ask(100, ADMIN)).body.clan.id, 1, 'admin không thuộc họ nào: dòng họ đầu tiên');
});

test('không xác định được dòng họ thì 404, không rơi sang họ khác', async () => {
    setup();
    assert.strictEqual((await ask(500, MEMBER)).statusCode, 404);
    assert.strictEqual((await ask(100, ADMIN, { clan_id: '99' })).statusCode, 404);
    assert.strictEqual((await ask(100, ADMIN, { clan_id: 'abc' })).statusCode, 404);
});

test('phản hồi không có tên người hay thông tin liên hệ, câu SQL cũng không đọc các cột đó', async () => {
    const mock = setup();
    const text = JSON.stringify((await ask(300, MEMBER)).body);
    for (const value of Object.values(SECRET)) assert.ok(!text.includes(value), value);
    const [query] = mock.find(/FROM people p LEFT JOIN accounts a/);
    assert.doesNotMatch(query.sql, /display_name|p\.phone|p\.email|p\.address/);
});

test('ít câu lệnh: chỉ đọc bảng con khi có quan hệ bị ẩn; gọi lại trong thời gian ngắn thì dùng cache', async () => {
    const mock = setup({ families: [FAMILIES[0]] });
    assert.strictEqual((await ask(300, MEMBER)).body.stats.summary.total, 3);
    await ask(300, MEMBER);
    assert.strictEqual(mock.find(/FROM people p LEFT JOIN accounts a/).length, 1);
    assert.strictEqual(mock.find(/JOIN children/).length, 0);
});

test('lỗi DB trả câu chung, không lộ thông báo thô', async () => {
    setup();
    createMockDb(() => { throw new Error('ER_SECRET table people'); });
    const original = console.error;
    console.error = () => {};
    try {
        const res = await ask(300, MEMBER);
        assert.strictEqual(res.statusCode, 500);
        assert.doesNotMatch(JSON.stringify(res.body), /ER_SECRET/);
    } finally {
        console.error = original;
    }
});
