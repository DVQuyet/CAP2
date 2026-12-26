// Hồ sơ gắn tài khoản chưa duyệt không có trên cây thì trợ lý cũng không kể tên (đồ thị dùng đúng điều kiện của truy vấn cây).
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { ACTIVE_TREE_MEMBER_WHERE_SQL } = require('../src/modules/manager/common.service');
const { FINGERPRINT_SQL } = require('../src/modules/chatbot/graphVersion');
const relationshipEngine = require('../src/modules/chatbot/relationshipEngine');
const memberSearch = require('../src/modules/chatbot/memberSearchService');
const { handleMissingInfo } = require('../src/modules/chatbot/missingInfoHandler');

const CLAN = 21;
const PEOPLE = [
    { id: 1, clan_id: CLAN, display_name: 'Lê Văn Đạt', gender: 1, generation: 1, is_living: 1, status: 'active' },
    { id: 2, clan_id: CLAN, display_name: 'Lê Thị Chờ', gender: 2, generation: 2, is_living: 1, status: 'pending' },
    { id: 3, clan_id: CLAN, display_name: 'Lê Văn Không', gender: 1, generation: 2, is_living: 1, status: null },
];
const squash = (sql) => sql.replace(/\s+/g, ' ');

// DB giả đọc đúng điều kiện trong câu SQL: chỉ bỏ tài khoản chưa duyệt khi truy vấn có hỏi.
function setup() {
    createMockDb(async (sql) => {
        const active = squash(sql).includes(squash(ACTIVE_TREE_MEMBER_WHERE_SQL).trim());
        if (/FROM people p LEFT JOIN accounts a/.test(sql)) return [PEOPLE.filter((row) => !active || row.status !== 'pending')];
        if (/FROM people p WHERE p\.clan_id = \? AND/.test(squash(sql))) return [PEOPLE.filter((row) => /Chờ/.test(row.display_name))];
        if (/FROM people WHERE clan_id = \? AND id IN/.test(sql)) return [PEOPLE.map(({ id }) => ({ id, avatar_url: null, avatar_media_id: null }))];
        return [[]];
    });
    relationshipEngine.clearClanCache(CLAN);
}

for (const canSeeSensitive of [false, true]) {
    const who = canSeeSensitive ? 'quản lý' : 'thành viên thường';
    test(`"Ai chưa có ảnh?" và tìm theo tên không trả người chờ duyệt (${who})`, async () => {
        setup();
        await relationshipEngine.runWithViewer({ canSeeSensitive }, async () => {
            const photo = await handleMissingInfo({ clanId: CLAN, parsed: { intent: 'missing_info', entities: { field: 'photo' } }, turn: { user: { role_id: 3 } } });
            assert.match(photo.answer, /Lê Văn Đạt[\s\S]*Lê Văn Không/);
            assert.doesNotMatch(JSON.stringify(photo), /Lê Thị Chờ/);
            assert.equal((await memberSearch.resolvePerson({ clanId: CLAN, names: ['Lê Thị Chờ'] })).status, 'not_found');
        });
    });
}

test('duyệt tài khoản làm đổi phiên bản đồ thị nên người vừa duyệt hiện ngay', () => {
    assert.match(FINGERPRINT_SQL, /FROM accounts/);
    assert.match(FINGERPRINT_SQL, /\.status/);
});
