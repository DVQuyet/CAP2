// Số phiên bản cây: tăng khi ghi, đổi khác sau khi khởi động lại, và chỉ trả cho đúng dòng họ của người hỏi.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { createMockDb, mockRes } = require('./helpers.mockDb');

const REVISION_PATH = require.resolve('../src/modules/genealogy/treeRevision');
const freshRevision = () => {
    delete require.cache[REVISION_PATH];
    return require('../src/modules/genealogy/treeRevision');
};

test('ghi cây làm số phiên bản tăng, dòng họ khác không đổi', () => {
    const revision = freshRevision();
    const before = revision.getTreeRevision(7);
    const other = revision.getTreeRevision(8);
    const bumped = revision.bumpTreeRevision(7);
    assert.strictEqual(bumped.previous, before);
    assert.ok(Number(bumped.revision) > Number(before));
    assert.strictEqual(revision.getTreeRevision(7), bumped.revision);
    assert.strictEqual(revision.getTreeRevision('7'), bumped.revision);
    assert.strictEqual(revision.getTreeRevision(8), other);
});

test('hai lần ghi trong cùng một mili giây vẫn ra hai số khác nhau', (t) => {
    const revision = freshRevision();
    t.mock.method(Date, 'now', () => revision.BOOT_REVISION);
    const first = revision.bumpTreeRevision(3);
    const second = revision.bumpTreeRevision(3);
    assert.notStrictEqual(first.revision, second.revision);
    assert.strictEqual(second.previous, first.revision);
    assert.ok(Number(second.revision) > Number(first.revision));
});

test('khởi động lại tiến trình: số khác số cũ, kể cả dòng họ chưa ghi lần nào', (t) => {
    let now = 1_800_000_000_000;
    t.mock.method(Date, 'now', () => now);
    const firstRun = freshRevision();
    const untouched = firstRun.getTreeRevision(5);
    const written = firstRun.bumpTreeRevision(6).revision;
    now += 30_000; // tiến trình mới bắt đầu sau đó
    const secondRun = freshRevision();
    assert.notStrictEqual(secondRun.getTreeRevision(5), untouched);
    assert.notStrictEqual(secondRun.getTreeRevision(6), written);
    assert.ok(Number(secondRun.getTreeRevision(6)) > Number(written));
});

test('mã dòng họ không hợp lệ thì không có số và không ghi gì', () => {
    const revision = freshRevision();
    for (const bad of [null, undefined, 0, -1, 'abc', 1.5]) {
        assert.strictEqual(revision.getTreeRevision(bad), null);
        assert.strictEqual(revision.bumpTreeRevision(bad), null);
    }
});

test('emitTreeUpdated tăng số kể cả khi socket chưa sẵn sàng, và gửi kèm số cũ lẫn số mới', (t) => {
    const revision = freshRevision();
    delete require.cache[require.resolve('../src/socket/treeRealtime')];
    const { emitTreeUpdated } = require('../src/socket/treeRealtime');
    t.mock.method(console, 'warn', () => {});

    const before = revision.getTreeRevision(11);
    emitTreeUpdated({ app: { locals: {} }, user: { id: 1 } }, 11, { action: 'person_updated' });
    const afterOffline = revision.getTreeRevision(11);
    assert.ok(Number(afterOffline) > Number(before));

    const sent = [];
    const io = { to: (room) => ({ emit: (name, data) => sent.push({ room, name, data }) }) };
    emitTreeUpdated({ app: { locals: { io } }, user: { id: 1 } }, 11, { action: 'tree_layout_updated' });
    assert.strictEqual(sent.length, 1);
    assert.strictEqual(sent[0].room, 'clan_11');
    assert.strictEqual(sent[0].data.previous_revision, afterOffline);
    assert.strictEqual(sent[0].data.revision, revision.getTreeRevision(11));
    assert.ok(Number(sent[0].data.revision) > Number(afterOffline));
});

// Người gọi thuộc dòng họ 4; dòng họ 9 là của người khác và đã có lần ghi riêng.
async function askRevision(user, query = {}) {
    const revision = freshRevision();
    revision.bumpTreeRevision(9);
    const mock = createMockDb((sql) => {
        if (/FROM accounts a/.test(sql)) return [[{ clan_id: 4 }]];
        if (/FROM clans/.test(sql)) return [[{ id: 9 }]];
        return [[]];
    });
    delete require.cache[require.resolve('../src/modules/genealogy/treeRevision.controller')];
    const res = mockRes();
    await require('../src/modules/genealogy/treeRevision.controller')
        .getTreeRevision({ user, query, params: {}, body: {}, app: { locals: {} } }, res);
    return { res, mock, revision };
}

for (const role of ['member', 'manager']) {
    test(`GET tree-revision: ${role} chỉ nhận số của dòng họ mình, bỏ qua clan_id tự gửi`, async () => {
        const { res, mock, revision } = await askRevision({ id: 21, role_name: role }, { clan_id: '9' });
        assert.strictEqual(res.statusCode, 200);
        assert.strictEqual(res.body.clan_id, 4);
        assert.strictEqual(res.body.revision, revision.getTreeRevision(4));
        assert.notStrictEqual(res.body.revision, revision.getTreeRevision(9));
        assert.strictEqual(res.headers['Cache-Control'], 'no-store');
        // Chỉ một truy vấn tìm dòng họ; không đọc people/families/children.
        assert.strictEqual(mock.calls.length, 1);
        assert.ok(!mock.calls.some((call) => /FROM (people|families|children)\b/.test(call.sql)));
    });
}

test('GET tree-revision: admin chọn được dòng họ như khi xem cây', async () => {
    const { res, revision } = await askRevision({ id: 1, role_name: 'admin' }, { clan_id: '9' });
    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.body.clan_id, 9);
    assert.strictEqual(res.body.revision, revision.getTreeRevision(9));
});

test('GET tree-revision: tài khoản chưa thuộc dòng họ nào nhận 404, không có số', async () => {
    const revision = freshRevision();
    createMockDb(() => [[]]);
    delete require.cache[require.resolve('../src/modules/genealogy/treeRevision.controller')];
    const res = mockRes();
    await require('../src/modules/genealogy/treeRevision.controller')
        .getTreeRevision({ user: { id: 30, role_name: 'member' }, query: {}, params: {}, body: {}, app: { locals: {} } }, res);
    assert.strictEqual(res.statusCode, 404);
    assert.strictEqual(res.body.revision, undefined);
    assert.ok(revision.getTreeRevision(4));
});
