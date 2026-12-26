process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { Writable } = require('stream');
const { createMockDb } = require('./helpers.mockDb');
const controller = require('../src/modules/genealogy/bookPdf.controller');
const { buildBookModel, collectBookText } = require('../src/modules/genealogy/bookPdf.model');
const { checkRole, verifyToken } = require('../src/middleware/authMiddleware');

const people = [
    { id: 1, display_name: 'Đinh Văn Ba', gender: 1, generation: 1, birth_date: '1940-11-15', birth_date_precision: 'exact', is_living: 0 },
    { id: 2, display_name: 'Lê Thị Bí Mật', gender: 2, generation: 1, birth_date: '1945-01-01', birth_date_precision: 'year', is_living: 1 },
    { id: 3, display_name: 'Đinh Văn Con', gender: 1, generation: 2, birth_date: '1970-05-05', birth_date_precision: 'exact', is_living: 1 },
    { id: 4, display_name: 'Đinh Thị Cháu', gender: 2, generation: 3, birth_date: '2001-01-01', birth_date_precision: 'exact', is_living: 1 },
];
const families = [
    { id: 10, father_id: 1, mother_id: 2, visibility: 'managers' },
    { id: 11, father_id: 3, mother_id: null, visibility: 'public' },
];
const children = [{ family_id: 10, person_id: 3 }, { family_id: 11, person_id: 4 }];

const installDb = ({ clanId = 1, accountClan = 1 } = {}) => createMockDb(async (sql) => {
    if (/FROM accounts a/.test(sql) && /clan_id/.test(sql)) return [[{ clan_id: accountClan, person_id: 3 }]];
    if (/FROM clans WHERE id = \? LIMIT 1/.test(sql) && /clan_name/.test(sql)) return [[{ clan_name: 'Họ Đinh "Nam"/Định' }]];
    if (/FROM clans WHERE id/.test(sql)) return [[{ id: clanId }]];
    if (/FROM people p/.test(sql)) return [people];
    if (/FROM families f STRAIGHT_JOIN children c/.test(sql)) return [children];
    if (/FROM families WHERE clan_id/.test(sql)) return [families];
    return [[]];
});

const fakeRes = () => {
    const chunks = [];
    const res = new Writable({ write(chunk, _enc, cb) { chunks.push(chunk); cb(); } });
    res.statusCode = 200;
    res.headers = {};
    res.body = null;
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (body) => { res.body = body; res.end(); return res; };
    res.setHeader = (key, value) => { res.headers[key] = value; };
    res.buffer = () => Buffer.concat(chunks);
    return res;
};
const finished = (res) => new Promise((resolve) => (res.writableFinished ? resolve() : res.on('finish', resolve)));
const MANAGER = { id: 9, role_id: 2, role_name: 'manager' };
const MEMBER = { id: 5, role_id: 3, role_name: 'member' };

test('quản lý: PDF đúng kiểu, bắt đầu %PDF, tên file an toàn, có mọi người kể cả quan hệ managers', async () => {
    const mock = installDb();
    const res = fakeRes();
    await controller.exportBookPdfManager({ user: MANAGER, query: {}, params: {} }, res);
    await finished(res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.headers['Content-Type'], 'application/pdf');
    assert.match(res.headers['Content-Disposition'], /^attachment; filename="so-gia-pha-ho-dinh-nam-dinh\.pdf"; filename\*=UTF-8''/);
    assert.strictEqual(res.headers['Cache-Control'], 'no-store');
    assert.strictEqual(res.buffer().subarray(0, 5).toString(), '%PDF-');
    assert.strictEqual(mock.find(/FROM families WHERE clan_id/)[0].params[0], 1);
});

test('quản lý: bỏ qua clan_id trong query, chỉ lấy dòng họ của chính mình', async () => {
    const mock = installDb({ accountClan: 1 });
    const res = fakeRes();
    await controller.exportBookPdfManager({ user: MANAGER, query: { clan_id: '2' }, params: {} }, res);
    await finished(res);
    assert.strictEqual(res.statusCode, 200);
    for (const call of mock.find(/FROM (people p|families)/)) assert.strictEqual(call.params[0], 1);
});

test('câu lấy người có nối bảng accounts: thiếu thì MySQL báo không có cột a.id và tải PDF lỗi 500', async () => {
    const mock = installDb({ accountClan: 1 });
    const res = fakeRes();
    await controller.exportBookPdfManager({ user: MANAGER, query: {}, params: {} }, res);
    await finished(res);
    const [call] = mock.find(/FROM people p/);
    assert.match(call.sql, /LEFT JOIN accounts a ON a\.person_id = p\.id\s+LEFT JOIN archived_members am/);
});

test('admin chọn được dòng họ bằng clan_id; clan_id không có thì 404 khi không có dòng họ nào', async () => {
    const mock = installDb({ clanId: 7 });
    const res = fakeRes();
    await controller.exportBookPdfManager({ user: { id: 1, role_id: 1, role_name: 'admin' }, query: { clan_id: '7' }, params: {} }, res);
    await finished(res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(mock.find(/FROM families WHERE clan_id/)[0].params[0], 7);

    createMockDb(async () => [[]]);
    const res404 = fakeRes();
    await controller.exportBookPdfManager({ user: { id: 1, role_id: 1, role_name: 'admin' }, query: {}, params: {} }, res404);
    assert.strictEqual(res404.statusCode, 404);
});

test('bộ lọc sai trả 400 và không đụng DB người/quan hệ', async () => {
    const mock = installDb();
    for (const query of [{ generation_from: 'abc' }, { generation_from: '4', generation_to: '2' }, { root_id: '1 OR 1=1' }]) {
        const res = fakeRes();
        await controller.exportBookPdfManager({ user: MANAGER, query, params: {} }, res);
        assert.strictEqual(res.statusCode, 400, JSON.stringify(query));
    }
    assert.strictEqual(mock.find(/FROM people p/).length, 0);
});

test('thành viên: không thấy người/quan hệ visibility=managers; quản lý thấy', async () => {
    installDb();
    const member = await controller.loadBookSource(1, MEMBER);
    const manager = await controller.loadBookSource(1, MANAGER);
    const memberText = collectBookText(buildBookModel(member, {}));
    const managerText = collectBookText(buildBookModel(manager, {}));
    assert.ok(!memberText.includes('Bí Mật'), 'thành viên không được thấy người chỉ có quan hệ managers');
    assert.ok(managerText.includes('Bí Mật'));
    assert.ok(!member.people.some((p) => p.id === 2));
    assert.ok(member.families.every((f) => Number(f.mother_id) !== 2));
    assert.ok(manager.families.some((f) => Number(f.mother_id) === 2));
});

test('thành viên: PDF của dòng họ mình, bỏ qua clan_id; chưa thuộc dòng họ nào thì 403', async () => {
    const mock = installDb({ accountClan: 1 });
    const res = fakeRes();
    await controller.exportBookPdfMember({ user: MEMBER, query: { clan_id: '2' }, params: {} }, res);
    await finished(res);
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.headers['Content-Type'], 'application/pdf');
    assert.strictEqual(res.buffer().subarray(0, 5).toString(), '%PDF-');
    for (const call of mock.find(/FROM (people p|families)/)) assert.strictEqual(call.params[0], 1);

    installDb({ accountClan: null });
    const res403 = fakeRes();
    await controller.exportBookPdfMember({ user: MEMBER, query: {}, params: {} }, res403);
    assert.strictEqual(res403.statusCode, 403);
});

test('bộ lọc đời đi qua tới nội dung PDF (kiểm bằng mô hình cùng nguồn dữ liệu)', async () => {
    installDb();
    const source = await controller.loadBookSource(1, MANAGER);
    const only2 = buildBookModel(source, { generationFrom: 2, generationTo: 2 });
    assert.deepStrictEqual(only2.generations.map((g) => g.generation), [2]);
});

const gate = (router, method, path) => router.stack.find((l) => l.route && l.route.path === path && l.route.methods[method]);

test('quyền: route manager chỉ admin/manager (member 403); route member cho cả ba vai, đều qua verifyToken', () => {
    const guard = checkRole(['admin', 'manager']);
    for (const [role, expected] of [['member', 403], ['manager', 'next'], ['admin', 'next']]) {
        const res = fakeRes();
        let nexted = false;
        guard({ user: { role_name: role } }, res, () => { nexted = true; });
        if (expected === 'next') assert.ok(nexted); else assert.strictEqual(res.statusCode, expected);
    }
    const managerLayer = gate(require('../src/modules/manager/manager.routes'), 'get', '/tree/genealogy-book.pdf');
    assert.ok(managerLayer, 'thiếu route /tree/genealogy-book.pdf');
    assert.strictEqual(managerLayer.route.stack.length, 4); // verifyToken, checkRole, bookPdfRateLimit, handler
    const memberLayer = gate(require('../src/modules/member/member.routes'), 'get', '/genealogy-book.pdf');
    assert.ok(memberLayer, 'thiếu route /genealogy-book.pdf');
    assert.strictEqual(memberLayer.route.stack.length, 4);
    assert.strictEqual(memberLayer.route.stack[0].handle, verifyToken);
    assert.strictEqual(managerLayer.route.stack[0].handle, verifyToken);
    const { bookPdfRateLimit } = require('../src/middleware/actionRateLimit');
    assert.strictEqual(memberLayer.route.stack[2].handle, bookPdfRateLimit);
    assert.strictEqual(managerLayer.route.stack[2].handle, bookPdfRateLimit);
});
