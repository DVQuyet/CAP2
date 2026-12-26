// Admin ghi dữ liệu mà không nêu dòng họ: trước đây trúng dòng họ có id nhỏ nhất, nay phải trả 400.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const manager = require('../src/modules/manager/dashboard.controller');
const { updateClan } = require('../src/modules/admin/admin.controller');
const tree = require('../src/modules/genealogy/tree.controller');
const audit = require('../src/modules/genealogy/genealogyAudit.controller');

const clans = { 1: { id: 1, clan_name: 'Họ đầu tiên' }, 9: { id: 9, clan_name: 'Họ Đinh' } };
const fixture = () => createMockDb((sql, params) => {
    if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 9 }]];
    if (/FROM clans ORDER BY id ASC/.test(sql)) return [[clans[1]]];
    if (/FROM clans WHERE id/.test(sql)) return [[clans[params[0]]].filter(Boolean)];
    return [[]];
});
async function call(handler, roleId, body, query = {}) {
    const res = mockRes();
    await handler({
        user: { id: 1, role_id: roleId, role_name: roleId === 1 ? 'admin' : 'manager' },
        params: {}, query, body, headers: {}, app: { locals: {} },
    }, res);
    return res;
}
const info = { clan_name: 'Tên mới', history: '', hall_address: '' };

for (const [name, handler, body] of [
    ['sửa thông tin dòng họ', manager.updateClanInfo, info],
    ['thêm người vào cây', tree.createPerson, { surname: 'Đinh', first_name: 'Mới', is_living: 0 }],
    ['tạo gia đình', tree.createFamily, { father_id: 3 }],
    ['sửa đời hàng loạt', audit.recomputeGenerations, {}],
    ['đổi chính sách gia phả', audit.updateGenealogyPolicy, { policy: { region: 'north' } }],
]) {
    test(`admin ${name} mà thiếu clan_id: 400, không ghi`, async () => {
        const mock = fixture();
        const res = await call(handler, 1, body);
        assert.equal(res.statusCode, 400, JSON.stringify(res.body));
        assert.match(res.body.message, /chọn dòng họ/);
        assert.equal(mock.find(/^(INSERT|UPDATE|BEGIN)/).length, 0);
    });
}

test('sửa thông tin dòng họ trúng đúng họ được nêu; quản lý luôn trúng họ của mình', async () => {
    for (const [roleId, body, query] of [[1, { ...info, clan_id: 9 }, {}], [1, info, { clan_id: '9' }], [2, { ...info, clan_id: 1 }, {}]]) {
        const mock = fixture();
        const res = await call(manager.updateClanInfo, roleId, body, query);
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        assert.equal(Number(mock.find(/^UPDATE clans/)[0].params.at(-1)), 9);
    }
});

const updated = (mock) => {
    const { sql, params } = mock.find(/^UPDATE clans/)[0];
    return Object.fromEntries(/SET (.+) WHERE/.exec(sql)[1].split(', ').map((part, index) => [part.split(' ')[0], params[index]]));
};

test('chỉ đổi tên dòng họ: lịch sử và địa chỉ nhà thờ họ không bị xóa; gửi trống thì mới xóa', async () => {
    for (const [body, expected] of [
        [{ clan_name: 'Tên mới' }, { clan_name: 'Tên mới' }],
        [{ clan_name: 'Tên mới', history: ' Từ Nghệ An ' }, { clan_name: 'Tên mới', history: 'Từ Nghệ An' }],
        [info, { clan_name: 'Tên mới', history: null, hall_address: null }],
    ]) {
        const asManager = fixture();
        assert.equal((await call(manager.updateClanInfo, 2, body)).statusCode, 200);
        assert.deepEqual(updated(asManager), expected);

        const asAdmin = fixture();
        const res = mockRes();
        await updateClan({ params: { clanId: '9' }, body }, res);
        assert.equal(res.statusCode, 200, JSON.stringify(res.body));
        assert.deepEqual(updated(asAdmin), expected);
    }
});
