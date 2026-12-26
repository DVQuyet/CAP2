const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { getMemoryReaderOptions } = require('../src/modules/member/memberMemory.controller');

const readers = [
    { person_id: 7, display_name: 'An', generation: 4, clan_id: 3, account_id: 12, email: 'an@example.com' },
    { person_id: 8, display_name: 'An', generation: null, clan_id: 3, account_id: null, email: null },
];

async function loadAs(roleId) {
    const mock = createMockDb(sql => {
        if (sql.includes('AS account_email')) return [[{ account_id: 12, clan_id: 3 }]];
        if (sql.includes('FROM people p')) return [readers];
    });
    const res = mockRes();
    await getMemoryReaderOptions({ user: { id: 12, role_id: roleId } }, res);
    assert.equal(res.statusCode, 200);
    return { res, mock };
}

test('thành viên thường chỉ nhận tên và đời của người đọc, không có email', async () => {
    const { res } = await loadAs(3);
    assert.deepEqual(res.body.readers, readers.map(({ email: _email, ...reader }) => reader));
    assert.doesNotMatch(JSON.stringify(res.body), /email|@/);
});

test('admin và quản lý vẫn thấy email người đọc', async () => {
    for (const roleId of [1, 2]) assert.deepEqual((await loadAs(roleId)).res.body, { success: true, readers });
});

test('người đọc được nhóm theo người, email lấy theo đúng tài khoản đã chọn', async () => {
    const { mock } = await loadAs(2);
    const queries = mock.find(/FROM people p/);
    assert.equal(queries.length, 1);
    const [{ sql, params }] = queries;
    assert.deepEqual(params, [3]);
    assert.match(sql, /GROUP BY p\.id, p\.display_name, p\.generation, p\.clan_id\s*\)/i);
    assert.match(sql, /COALESCE\(MAX\(a\.id\), MAX\(ac\.account_id\)\) AS account_id/i);
    assert.match(sql, /SELECT r\.person_id, r\.display_name, r\.generation, r\.clan_id, r\.account_id, chosen\.email/i);
    assert.match(sql, /LEFT JOIN accounts chosen ON chosen\.id = r\.account_id/i);
});

test('tài khoản chưa liên kết dòng họ không được truy vấn danh sách người đọc', async () => {
    const mock = createMockDb(() => [[{ account_id: 12, clan_id: null }]]);
    const res = mockRes();
    await getMemoryReaderOptions({ user: { id: 12 } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(mock.find(/FROM people p/).length, 0);
});
