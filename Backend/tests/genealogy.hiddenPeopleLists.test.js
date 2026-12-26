// Danh sách chọn người (người đọc kỷ niệm, hồ sơ cho trợ lý): không kể người bị ẩn trên cây và người đã vào kho lưu trữ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const memory = require('../src/modules/member/memberMemory.controller');
const me = require('../src/modules/me/me.controller');

// Người 12 chỉ xuất hiện qua quan hệ bị ẩn với người 10.
const names = { 10: 'Đinh An', 11: 'Lê Bình', 12: 'Trần Ẩn', 13: 'Đinh Con' };
const families = [
    { id: 1, father_id: 10, mother_id: 11, visibility: 'public' }, { id: 2, father_id: 10, mother_id: 12, visibility: 'managers' },
];
const fixture = () => createMockDb((sql) => {
    if (/FROM families WHERE clan_id/.test(sql)) return [families];
    if (/FROM families f INNER JOIN children/.test(sql)) return [[{ family_id: 2, person_id: 13 }]];
    if (/FROM people p/.test(sql)) return [Object.entries(names).map(([id, display_name]) => ({ id: Number(id), person_id: Number(id), display_name }))];
    if (/FROM accounts a/.test(sql)) return [[{ account_id: 5, account_person_id: 10, person_id: 10, clan_id: 3, membership_clan_id: 3 }]];
    if (/FROM people WHERE id/.test(sql)) return [[{ id: 10, clan_id: 3 }]];
    return [[]];
});

for (const [name, handler, listOf] of [
    ['người đọc kỷ niệm', memory.getMemoryReaderOptions, (body) => body.readers.map((row) => row.person_id)],
    ['hồ sơ cho trợ lý', me.listContextPeople, (body) => body.people.map((row) => row.id)],
]) {
    test(`${name}: thành viên thường không thấy người bị ẩn, quản lý thấy đủ`, async () => {
        for (const [roleId, expected] of [[3, [10, 11, 13]], [2, [10, 11, 12, 13]]]) {
            const mock = fixture();
            const res = mockRes();
            await handler({ user: { id: 5, role_id: roleId }, query: {} }, res);
            assert.equal(res.statusCode, 200, JSON.stringify(res.body));
            assert.deepEqual(listOf(res.body), expected);
            assert.match(mock.find(/FROM people p/)[0].sql, /NOT EXISTS \( SELECT 1 FROM archived_members/);
        }
    });
}
