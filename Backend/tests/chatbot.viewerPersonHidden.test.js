// Góc nhìn lưu trong account_people: người nay đã bị lưu trữ hoặc bị ẩn với thành viên thường thì trợ lý không dùng nữa.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { resolveViewerPersonId } = require('../src/modules/chatbot/viewerPerson');

const CLAN = 13;
// Tài khoản 9: hồ sơ chính 21, hai liên kết 'self' là 30 và 31 (mới nhất đứng trước).
function setup({ archived = [], hiddenFamily = null, roleId = 3 } = {}) {
    return createMockDb((sql) => {
        if (/FROM accounts a JOIN people p/.test(sql)) return [[{ id: 21 }]];
        if (/SELECT role_id FROM accounts/.test(sql)) return [[{ role_id: roleId }]];
        if (/FROM account_people/.test(sql)) {
            const skipArchived = /NOT EXISTS \( SELECT 1 FROM archived_members/.test(sql);
            return [[31, 30].filter((id) => !(skipArchived && archived.includes(id))).map((id) => ({ person_id: id }))];
        }
        if (/FROM families WHERE clan_id/.test(sql)) return [hiddenFamily ? [hiddenFamily] : []];
        return [[]];
    });
}

test('liên kết còn nguyên thì vẫn chọn được như cũ', async () => {
    setup();
    assert.equal(await resolveViewerPersonId(9, 21, CLAN, 31), 31);
    assert.equal(await resolveViewerPersonId(9, 21, CLAN, 30), 30);
});

test('người trong liên kết đã bị lưu trữ: không chọn được, về hồ sơ chính', async () => {
    setup({ archived: [31] });
    assert.equal(await resolveViewerPersonId(9, 21, CLAN, 31), 21);
    assert.equal(await resolveViewerPersonId(9, 21, CLAN, 30), 30);
});

test('người trong liên kết nay bị ẩn với thành viên thường: thành viên không chọn được, quản lý vẫn chọn được', async () => {
    const hiddenFamily = { id: 1, father_id: 40, mother_id: 31, visibility: 'managers' };
    setup({ hiddenFamily });
    assert.equal(await resolveViewerPersonId(9, 21, CLAN, 31), 21);
    assert.equal(await resolveViewerPersonId(9, 21, CLAN, 30), 30);
    setup({ hiddenFamily, roleId: 2 });
    assert.equal(await resolveViewerPersonId(9, 21, CLAN, 31), 31);
});
